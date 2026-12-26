package app.hush.player.community;

import android.content.Context;
import android.media.*;
import android.net.Uri;
import android.os.*;
import org.json.*;

/** Native streaming engine. Commands carry a generation so old callbacks cannot replace a new track. */
final class Stream {
    private static final Handler main=new Handler(Looper.getMainLooper());
    private static final AudioAttributes attrs=new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private static volatile MediaPlayer player;
    private static Context context;
    private static AudioFocusRequest focus;
    private static Track track;
    private static long token;
    private static boolean ready, playing, resumeAfterFocus, duck;
    private static int volume=1000, gain=1000;
    private static volatile int preferred;

    static boolean owns(String id){return player!=null && track.id.equals(id);}
    static void open(Context app,long serial,String src,long start,Track item){
        release();
        context=app;
        token=serial;
        track=item;
        Uri uri=Uri.parse(src);
        if(!"https".equals(uri.getScheme()) || uri.getHost()==null ||
           !uri.getHost().endsWith(".saavncdn.com") || uri.getUserInfo()!=null || uri.getPort()!=-1){
            event("error",0);return;
        }
        MediaPlayer next=new MediaPlayer();
        player=next;
        volume=1000;
        try{
            focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener(change->{if(next==player)focusChanged(change);},main).build();
            next.setWakeMode(app,PowerManager.PARTIAL_WAKE_LOCK);
            next.setAudioAttributes(attrs);
            next.setOnErrorListener((p,what,extra)->{if(p==player) fail();return true;});
            next.setOnInfoListener((p,info,extra)->{
                if(p==player && playing && (info==MediaPlayer.MEDIA_INFO_BUFFERING_START||info==MediaPlayer.MEDIA_INFO_BUFFERING_END))
                    Playback.update(app,track,true,p.getCurrentPosition(),info==MediaPlayer.MEDIA_INFO_BUFFERING_START);
                return false;
            });
            next.setOnPreparedListener(p->{
                if(p!=player)return;
                ready=true;
                track.duration=p.getDuration();
                if(start>0 && start<track.duration)p.seekTo(start,MediaPlayer.SEEK_CLOSEST);
                play();
            });
            next.setOnSeekCompleteListener(p->{
                if(p!=player)return;
                int pos=p.getCurrentPosition();
                Playback.progress(pos);event("seeked",pos);
            });
            next.setOnCompletionListener(p->{
                if(p!=player)return;
                event("ended",track.duration);
                release();
                Playback.betweenTracks();
            });
            if(preferred!=0)route(app,preferred);
            next.setDataSource(src);
            Playback.update(context,item,true,start,true);
            next.prepareAsync();
        }catch(Exception e){fail();}
    }
    private static void event(String kind,long pos){
        Main.js("window.streamEvent?.("+token+",'"+kind+"',"+pos+","+track.duration+")");
    }
    private static void fail(){event("error",0);release();Playback.betweenTracks();}
    private static void focusChanged(int change){
        switch(change){
            case AudioManager.AUDIOFOCUS_LOSS: pause(false);break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT: if(playing)pause(true);break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK: duck=true;applyVolume();break;
            case AudioManager.AUDIOFOCUS_GAIN:
                duck=false;applyVolume();if(resumeAfterFocus)play();break;
        }
    }
    private static void play(){
        if(player==null||!ready)return;
        if(context.getSystemService(AudioManager.class).requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){
            pause(false);return;
        }
        try{
            resumeAfterFocus=false;
            applyVolume();
            player.start();
            playing=true;
            int pos=player.getCurrentPosition();
            Playback.update(context,track,true,pos,false);
            event("playing",pos);
            main.removeCallbacks(tick);
            main.postDelayed(tick,250);
        }catch(IllegalStateException e){fail();}
    }
    private static void pause(boolean temporary){
        if(player==null)return;
        if(!ready){event("paused",0);release();Playback.stopClock();return;}
        if(playing)player.pause();
        playing=false;
        resumeAfterFocus=temporary;
        main.removeCallbacks(tick);
        int pos=player.getCurrentPosition();
        checkpoint();
        event("paused",pos);
        Playback.update(context,track,false,pos,false);
        if(!temporary)abandon();
    }
    private static final Runnable tick=new Runnable(){
        long last;
        @Override public void run(){
            if(player==null || !playing)return;
            int pos=player.getCurrentPosition();
            event("time",pos);
            if(Math.abs(pos-last)>=5000){last=pos;Playback.progress(pos);checkpoint();}
            main.postDelayed(this,Main.away?1400:250);
        }
    };
    static void checkpoint(){
        if(!ready||player==null)return;
        try{
            int pos=player.getCurrentPosition();
            JSONObject point=new JSONObject().put("id",track.id).put("pos",pos/1000.0)
                .put("duration",track.duration/1000.0).put("at",System.currentTimeMillis());
            context.getSharedPreferences("listening",0).edit().putString("clock",point.toString()).apply();
        }catch(JSONException|IllegalStateException ignored){}
    }
    static void release(){
        main.removeCallbacks(tick);
        if(player!=null){
            MediaPlayer old=player;
            player=null;old.release();
            abandon();
        }
        focus=null;
        playing=ready=resumeAfterFocus=false;
    }
    private static void abandon(){
        if(focus!=null)context.getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
        duck=false;
    }
    static boolean handle(String action,long value){
        if(player==null)return false;
        switch(action){
            case "toggle": if(playing||!ready)pause(false);else play();return true;
            case "play":play();return true;
            case "pause":pause(false);return true;
            case "seek":if(ready)player.seekTo(Math.max(0,Math.min(value,track.duration)),MediaPlayer.SEEK_CLOSEST);return true;
            default:return false;
        }
    }
    static void transport(long serial,String action,long value){
        if(token!=serial)return;
        if("release".equals(action)){release();Playback.betweenTracks();}
        else if("volume".equals(action)){volume=(int)value;applyVolume();}
        else handle(action,value);
    }
    static void gain(int value){gain=value;applyVolume();}
    private static void applyVolume(){
        if(!ready||player==null)return;
        float level=Math.min(1f,Math.max(0f,(volume/1000f)*(gain/1000f)*(duck?.22f:1f)));
        player.setVolume(level,level);
    }
    private static AudioDeviceInfo[] devices(Context app){
        return app.getSystemService(AudioManager.class).getDevices(AudioManager.GET_DEVICES_OUTPUTS);
    }
    static void route(Context app,int id){
        AudioDeviceInfo target=null;
        for(AudioDeviceInfo device:devices(app))if(device.getId()==id)target=device;
        if(target==null)id=0;
        if(player==null||player.setPreferredDevice(target))preferred=id;
        Main.js("window.refreshOutputs?.()");
    }
    static String outputs(Context app){
        try{
            JSONArray list=new JSONArray();
            for(AudioDeviceInfo d:devices(app)){
                String kind;
                switch(d.getType()){
                    case 2:kind="Phone speaker";break;
                    case 3:case 4:kind="Wired";break;
                    case 8:case 23:case 26:case 27:case 30:kind="Bluetooth";break;
                    case 9:kind="HDMI";break;
                    case 11:case 12:case 22:kind="USB audio";break;
                    default:continue;
                }
                list.put(new JSONObject().put("id",d.getId()).put("kind",kind)
                    .put("name",d.getType()==2?kind:d.getProductName().toString()));
            }
            MediaPlayer p=player;
            AudioDeviceInfo active=p==null?null:p.getRoutedDevice();
            return new JSONObject().put("list",list).put("selected",preferred).put("active",active==null?-1:active.getId()).toString();
        }catch(Exception e){return "{\"list\":[]}";}
    }
}
