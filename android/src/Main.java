package app.hush.player.community;

import android.app.*;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.graphics.Color;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;
import org.json.*;

public final class Main extends Activity {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private static final String SITE = "https://huush.vercel.app/";
    private static final String JAM = "[0-9a-f]{24}";
    private static final String POSITION = "[a-zA-Z0-9_-]{1,64}[.][0-9]{1,8}";
    private static final Pattern SPOTIFY = Pattern.compile("https://open[.]spotify[.]com/(?:intl-[a-z-]+/|embed/)?(?:track|album|playlist)/[A-Za-z0-9]{22}");
    static Main current;
    static boolean away;
    WebView web;
    private boolean ready;
    private boolean disposed;
    private Intent pending;
    private String export;
    private ValueCallback<Uri[]> chooser;
    private volatile Jam room;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        current = this;
        pending = state == null ? getIntent() : null;
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        FrameLayout frame = new FrameLayout(this);
        frame.setFitsSystemWindows(true);
        frame.setBackgroundColor(Color.BLACK);
        setContentView(frame);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setHapticFeedbackEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new Assets());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if(message.messageLevel()==ConsoleMessage.MessageLevel.ERROR) {
                    String file=Uri.parse(message.sourceId()==null?"":message.sourceId()).getLastPathSegment();
                    if(file!=null && file.matches("[a-z]+[.]js"))
                        android.util.Log.w("HushUI","Script error in "+file+" at line "+message.lineNumber());
                }
                return true;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams options) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                boolean multi = options.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(multi ? "audio/*" : "*/*")
                        .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multi),1);
                } catch (ActivityNotFoundException missing) { chooser=null; cb.onReceiveValue(null); }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"HushAndroid");
        frame.addView(web, new FrameLayout.LayoutParams(-1,-1));
        web.loadUrl(ROOT);
    }

    final class Assets extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri=request.getUrl();
            if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())
                && uri.getHost()!=null && uri.getHost().matches("([a-zA-Z0-9-]+[.])*jiosaavn[.]com")) {
                open(new Intent(Intent.ACTION_VIEW,uri));
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri=request.getUrl();
            if (!uri.toString().startsWith(ROOT)) return null;
            String path=uri.getPath().substring(1);
            if(path.isEmpty()) path="index.html";
            try {
                if (path.matches("spotify/(album|playlist|track)/[a-zA-Z0-9]{22}")) {
                    return new WebResourceResponse("text/plain","UTF-8",
                        new ByteArrayInputStream(readEmbed(path)));
                }
                if(!path.matches("[a-zA-Z0-9_-]+[.][a-z]+")) throw new IOException();
                String type=mime(path);
                WebResourceResponse response=new WebResourceResponse(type, "UTF-8",getAssets().open(path));
                if(type.equals("text/html")) response.setResponseHeaders(Collections.singletonMap(
                    "Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "+
                    "img-src 'self' data: https://*.saavncdn.com https://*.jiosaavn.com; media-src blob: https://*.saavncdn.com; "+
                    "connect-src 'self' blob: https://huush.vercel.app https://*.saavncdn.com https://saavn.sumit.co https://lrclib.net; "+
                    "frame-src 'none'; object-src 'none'; base-uri 'none'"));
                return response;
            } catch(IOException e) {return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,null);}
        }
    }

    static String mime(String name) {
        switch(name.substring(name.lastIndexOf('.')+1)){
            case "css": return "text/css";
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "ttf": return "font/ttf";
            case "png": return "image/png";
            case "txt": return "text/plain";
            default: return "application/json";
        }
    }

    private static byte[] readEmbed(String path) throws IOException {
        HttpURLConnection page=(HttpURLConnection)new URL("https://open.spotify.com/embed/"+path.substring(8)).openConnection();
        page.setInstanceFollowRedirects(false);
        page.setConnectTimeout(9000);
        page.setReadTimeout(10000);
        try {
            if(page.getResponseCode()!=200) throw new IOException();
            try(InputStream input=page.getInputStream()){
                ByteArrayOutputStream buffer=new ByteArrayOutputStream();
                byte[] chunk=new byte[8192];
                int count;
                while((count=input.read(chunk))!=-1){
                    if(buffer.size()+count>3000000) throw new IOException();
                    buffer.write(chunk,0,count);
                }
                return buffer.toByteArray();
            }
        } finally {page.disconnect();}
    }

    static void js(String script) {
        Main app=current;
        if(app!=null && !app.disposed && app.ready) app.web.evaluateJavascript(script,null);
    }

    static void command(String name,long position){
        if(!Stream.handle(name,position)) js("window.hushCommand?.("+JSONObject.quote(name)+","+position+")");
    }

    private void deliver() {
        if(!ready || pending==null)return;
        Intent intent=pending;
        pending=null;
        Uri uri=intent.getData();
        if(uri!=null && "hush".equals(uri.getScheme())){
            String code=uri.getLastPathSegment();
            if(code==null)return;
            if("jam".equals(uri.getHost()) && code.matches(JAM)) {
                // Confirm the actual form was opened, without logging the invite or guest details.
                web.evaluateJavascript("((code)=>{window.offerJam(code);"+
                    "return !!document.querySelector('#sheet[open] #joinForm input') && "+
                    "document.querySelector('#joinForm input').value===code;})("+JSONObject.quote(code)+")",
                    shown -> android.util.Log.i("HushUI","Jam form matched: "+shown));
            }
            if("listen".equals(uri.getHost()) && code.matches(POSITION)) js("window.openHandoff("+JSONObject.quote(code)+")");
        } else if(Intent.ACTION_SEND.equals(intent.getAction())){
            String text=intent.getStringExtra(Intent.EXTRA_TEXT);
            if(text!=null && text.length()<=8192){
                Matcher match=SPOTIFY.matcher(text);
                js("window.receiveSpotify("+JSONObject.quote(match.find()?match.group():"")+")");
            }
        }
    }

    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);pending=intent;deliver();}
    @Override public void onBackPressed(){if(ready)command("back",0);else finish();}
    @Override protected void onResume(){
        super.onResume();
        away=false;
        Playback.visibilityChanged();
        js("window.refreshNotificationState?.();window.refreshOutputs?.()");
    }
    @Override protected void onStop(){
        Stream.checkpoint();
        away=true;
        Playback.visibilityChanged();
        super.onStop();
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        js("window.refreshNotificationState?.()");
    }
    void dispose(){
        if(disposed)return;
        disposed=true;
        if(room!=null)room.close();
        if(current==this)current=null;
        if(web.getParent()!=null)((ViewGroup)web.getParent()).removeView(web);
        web.removeJavascriptInterface("HushAndroid");
        web.destroy();
    }
    @Override protected void onDestroy(){
        if(current==this)Playback.finish(this);
        dispose();
        super.onDestroy();
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==1 && chooser!=null){
            Uri[] files=null;
            if(result==RESULT_OK && data!=null){
                ClipData clip=data.getClipData();
                if(clip!=null){
                    files=new Uri[clip.getItemCount()];
                    for(int i=0;i<files.length;i++)files[i]=clip.getItemAt(i).getUri();
                } else if(data.getData()!=null)files=new Uri[]{data.getData()};
            }
            ValueCallback<Uri[]> cb=chooser;
            chooser=null;
            cb.onReceiveValue(files);
        } else if(code==2 && export!=null){
            String contents=export;
            export=null;
            if(result!=RESULT_OK||data==null||data.getData()==null)return;
            try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
                if(out==null)throw new IOException();
                out.write(contents.getBytes(StandardCharsets.UTF_8));
                toast("Library exported");
            }catch(IOException|SecurityException e){toast("Export failed");}
        }
    }
    private void open(Intent intent){
        try{startActivity(intent);}catch(ActivityNotFoundException e){toast("Unavailable on this device");}
    }
    private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    private void share(String text,boolean copy){
        if(copy)getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Hush",text));
        else open(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share from Hush"));
    }
    final class Bridge {
        private void ui(Runnable action){runOnUiThread(()->{if(current==Main.this&&!disposed)action.run();});}
        @JavascriptInterface public void ready(){ui(()->{ready=true;deliver();});}
        @JavascriptInterface public void minimize(){ui(()->moveTaskToBack(true));}
        @JavascriptInterface public void track(String title,String artist,String image,boolean active,long duration,long pos,String id,String album){
            ui(()->{
                if(Stream.owns(id))return;
                Playback.update(Main.this,new Track(id,title,artist,album,image,duration),active,pos,false);
            });
        }
        @JavascriptInterface public void loved(boolean value){ui(()->Playback.liked=value);}
        @JavascriptInterface public void progress(long pos){ui(()->Playback.progress(pos));}
        @JavascriptInterface public void stream(long serial,String src,long pos,String title,String artist,String image,long duration,String id,String album){
            ui(()-> Stream.open(getApplicationContext(),serial,src,pos,new Track(id,title,artist,album,image,duration)));
        }
        @JavascriptInterface public void transport(long serial,String action,long value){ui(()->Stream.transport(serial,action,value));}
        @JavascriptInterface public void musicGain(int gain){ui(()->Stream.gain(gain));}
        @JavascriptInterface public String lastClock(){return getSharedPreferences("listening",0).getString("clock","");}
        @JavascriptInterface public String notificationState(){return Playback.status(Main.this);}
        @JavascriptInterface public void notifications(boolean explicit){ui(()->{
            String status=Playback.status(Main.this);
            if(Build.VERSION.SDK_INT>=33 && "permission".equals(status) && (!getPreferences(0).getBoolean("asked",false) ||
                (explicit && shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS)))){
                getPreferences(0).edit().putBoolean("asked",true).apply();
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},25);
            }else if(explicit)open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
        });}
        @JavascriptInterface public void testNotification(){ui(Playback::refresh);}
        @JavascriptInterface public void bluetooth(){ui(()->open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)));}
        @JavascriptInterface public void systemSettings(){ui(()->open(new Intent(Settings.ACTION_SETTINGS)));}
        @JavascriptInterface public boolean vivoPhone(){return "vivo".equalsIgnoreCase(Build.MANUFACTURER)||"iqoo".equalsIgnoreCase(Build.BRAND);}
        @JavascriptInterface public String islandState(){return !Island.enabled(Main.this)?"off":Settings.canDrawOverlays(Main.this)?"on":"permission";}
        @JavascriptInterface public void island(boolean enable){ui(()->{
            getSharedPreferences("listening",0).edit().putBoolean("island",enable).apply();
            if(enable&&!Settings.canDrawOverlays(Main.this))open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));
            Playback.visibilityChanged();
            js("window.refreshNotificationState?.()");
        });}
        @JavascriptInterface public void pinPlayer(){ui(()->{
            AppWidgetManager widgets=AppWidgetManager.getInstance(Main.this);
            if(!widgets.isRequestPinAppWidgetSupported()||!widgets.requestPinAppWidget(new ComponentName(Main.this,Widget.class),null,null))
                toast("Hold your home screen and choose Widgets → Hush");
        });}
        @JavascriptInterface public String outputs(){return Stream.outputs(Main.this);}
        @JavascriptInterface public void route(int id){ui(()->Stream.route(Main.this,id));}
        @JavascriptInterface public void move(String action,String code){
            if(!code.matches(POSITION))return;
            String link=SITE+"?listen="+code;
            ui(()->{
                if("chromeMove".equals(action))open(new Intent(Intent.ACTION_VIEW,Uri.parse(link)));
                else share(link,"copyMove".equals(action));
            });
        }
        @JavascriptInterface public void invite(String id,boolean copy){if(id.matches(JAM))ui(()->share(SITE+"#jam="+id,copy));}
        @JavascriptInterface public void exportLibrary(String json){ui(()->{
            export=json;
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"Hush-library.json"),2);
        });}
        @JavascriptInterface public synchronized String startJam(){
            if(away || disposed)return "";
            try{
                if(room==null || !room.open())room=new Jam(Main.this);
                return room.link;
            }catch(Exception e){return "";}
        }
        @JavascriptInterface public int jamState(String state){Jam r=room;return r==null?-1:r.publish(state);}
        @JavascriptInterface public void stopJam(){if(room!=null)room.close();}
        @JavascriptInterface public void shareJam(){ui(()->{if(room!=null && room.open()) share(room.link,false);});}
    }
}
