package app.hush.player.community;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.graphics.*;
import android.media.*;
import android.media.session.*;
import android.os.*;
import android.service.notification.StatusBarNotification;
import java.io.*;
import java.net.*;
import java.util.Collections;
import java.util.concurrent.*;

public final class Playback extends Service {
    static final String CHANNEL="playback";
    static final int ID=9;
    static final Handler main=new Handler(Looper.getMainLooper());
    private static final ExecutorService images=Executors.newSingleThreadExecutor();
    private static Playback live;
    static Track song;
    static Bitmap cover;
    static boolean active, liked;
    private static boolean buffering;
    private static long position;
    private static final Runnable gap=Playback::stopClock;

    private MediaSession session;
    private boolean foreground;
    private Island island;
    private final Runnable expire=()->{if(!active)stopSelf();};
    private final BroadcastReceiver changes=new BroadcastReceiver(){
        @Override public void onReceive(Context app,Intent intent){
            if(Intent.ACTION_SCREEN_OFF.equals(intent.getAction()))island.hide();
            else if(Intent.ACTION_USER_PRESENT.equals(intent.getAction()))island.refresh();
            else Main.command("pause",0);
        }
    };

    static void update(Context app,Track next,boolean playing,long pos,boolean waiting){
        main.removeCallbacks(gap);
        boolean changed=song==null||!song.id.equals(next.id)||!song.image.equals(next.image);
        song=next; active=playing; position=Math.max(0,pos); buffering=waiting;
        if(changed){cover=null;fetchArt(next);}
        if(live!=null)live.publish();
        else if(active){
            try{app.startForegroundService(new Intent(app,Playback.class));}
            catch(IllegalStateException|SecurityException blocked){Main.js("toast('Open Hush for background playback')");}
        }
        Widget.refresh(app);
    }
    private static void fetchArt(Track item){
        if(!item.image.matches("https://[a-zA-Z0-9.-]+[.](saavncdn|jiosaavn)[.]com/.*"))return;
        images.execute(()->{
            HttpURLConnection c=null;
            try{
                c=(HttpURLConnection)new URL(item.image).openConnection();
                c.setInstanceFollowRedirects(false); c.setConnectTimeout(4000);c.setReadTimeout(5000);
                if(c.getResponseCode()!=200||c.getContentLength()>4000000)return;
                try(InputStream input=c.getInputStream()){
                    Bitmap full=BitmapFactory.decodeStream(input);
                    if(full==null)return;
                    Bitmap art=Bitmap.createScaledBitmap(full,320,320,true);
                    main.post(()->{
                        if(song==null || !song.id.equals(item.id) || !song.image.equals(item.image))return;
                        cover=art;
                        if(live!=null){live.publish();Widget.refresh(live);}
                    });
                }
            }catch(IOException|RuntimeException ignored){}
            finally{if(c!=null)c.disconnect();}
        });
    }
    static void progress(long pos){
        position=Math.max(0,pos);
        if(live!=null&&song!=null)live.clock();
    }
    static void betweenTracks(){main.removeCallbacks(gap);main.postDelayed(gap,650);}
    static void stopClock(){active=buffering=false;if(live!=null){live.publish();Widget.refresh(live);}}
    static void visibilityChanged(){
        if(live==null)return;
        if(!Main.away)live.island.reset();
        if(active)live.publish();
    }
    static void refresh(){if(live!=null)live.publish();}

    static void channel(Context app){
        NotificationChannel channel=new NotificationChannel(CHANNEL,"Now playing",NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null,null);channel.setShowBadge(false);
        app.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }
    static String status(Context app){
        channel(app);
        NotificationManager nm=app.getSystemService(NotificationManager.class);
        for(StatusBarNotification notice:nm.getActiveNotifications()){
            if(notice.getId()!=ID)continue;
            MediaSession.Token token=notice.getNotification().extras.getParcelable(Notification.EXTRA_MEDIA_SESSION);
            if(token==null)return "missing";
            MediaController controller=new MediaController(app,token);
            return controller.getMetadata()!=null && controller.getPlaybackState()!=null?"active":"missing";
        }
        if(Build.VERSION.SDK_INT>=33 && app.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return "permission";
        if(!nm.areNotificationsEnabled())return "disabled";
        if(nm.getNotificationChannel(CHANNEL).getImportance()==0)return "channel";
        return active?"missing":"ready";
    }
    @Override public void onCreate(){
        super.onCreate();
        live=this;island=new Island(this);channel(this);
        session=new MediaSession(this,"Hush");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS|MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setPlaybackToLocal(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        session.setSessionActivity(Widget.open(this));
        session.setCallback(new MediaSession.Callback(){
            @Override public void onPlay(){Main.command("play",0);}
            @Override public void onPause(){Main.command("pause",0);}
            @Override public void onSkipToPrevious(){Main.command("prev",0);}
            @Override public void onSkipToNext(){Main.command("next",0);}
            @Override public void onSeekTo(long pos){Main.command("seek",pos);}
            @Override public void onStop(){onPause();stopSelf();}
            @Override public void onCustomAction(String action,Bundle extras){if("like".equals(action))Main.command("likeCurrent",0);}
        });
        IntentFilter filter=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        if(Build.VERSION.SDK_INT>=33) registerReceiver(changes,filter,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(changes,filter);
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(song==null)stopSelf();else publish();
        return START_NOT_STICKY;
    }
    private long queueId(){return song.id.hashCode() & 0xffffffffL;}
    private void clock(){
        int state=!active?PlaybackState.STATE_PAUSED:buffering?PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PLAYING;
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE
            |PlaybackState.ACTION_STOP|PlaybackState.ACTION_SKIP_TO_PREVIOUS|PlaybackState.ACTION_SKIP_TO_NEXT;
        if(song.duration>0)actions|=PlaybackState.ACTION_SEEK_TO;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .addCustomAction("like",liked?"Unlike":"Like",liked?android.R.drawable.btn_star_big_on:android.R.drawable.btn_star_big_off)
            .setActiveQueueItemId(queueId())
            .setState(state,position,state==PlaybackState.STATE_PLAYING?1f:0f,SystemClock.elapsedRealtime()).build());
    }

    // Publish the clock before notifying system players, including after buffering and on backgrounding.
    private void publish(){
        if(song==null)return;
        main.removeCallbacks(expire);
        if(!active)main.postDelayed(expire,180000);
        Bitmap art=cover!=null?cover:Bitmap.createScaledBitmap(BitmapFactory.decodeResource(getResources(),R.drawable.cover),144,144,true);
        Bitmap icon=Bitmap.createScaledBitmap(art,144,144,true);
        MediaMetadata meta=new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_MEDIA_ID,song.id)
            .putString(MediaMetadata.METADATA_KEY_TITLE,song.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST,song.artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM,song.album)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE,song.title)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE,song.artist)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_DESCRIPTION,song.album)
            .putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON,icon)
            .putBitmap(MediaMetadata.METADATA_KEY_ART,icon)
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,art)
            .putLong(MediaMetadata.METADATA_KEY_DURATION,song.duration).build();
        session.setMetadata(meta);
        session.setQueue(Collections.singletonList(new MediaSession.QueueItem(meta.getDescription(),queueId())));
        session.setQueueTitle(song.album.isEmpty()?song.title:song.album);
        if(!session.isActive())session.setActive(true);
        clock();
        Notification.Builder builder=new Notification.Builder(this,CHANNEL)
            .setSmallIcon(R.drawable.mark).setLargeIcon(art).setContentTitle(song.title).setContentText(song.artist)
            .setCategory(Notification.CATEGORY_TRANSPORT).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(Widget.open(this)).setOngoing(active).setOnlyAlertOnce(true).setShowWhen(false)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            .addAction(android.R.drawable.ic_media_previous,"Previous",Widget.control(this,"prev"))
            .addAction(active?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play,active?"Pause":"Play",Widget.control(this,"toggle"))
            .addAction(android.R.drawable.ic_media_next,"Next",Widget.control(this,"next"));
        if(Build.VERSION.SDK_INT>=31)builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        Notification notification=builder.build();
        try{
            if(!foreground){
                if(Build.VERSION.SDK_INT>=29)startForeground(ID,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                else startForeground(ID,notification);
                foreground=true;
            }else getSystemService(NotificationManager.class).notify(ID,notification);
        }catch(IllegalStateException|SecurityException denied){if(!foreground)stopSelf();}
        island.refresh();
    }
    static void finish(Context context){
        main.removeCallbacks(gap);Stream.checkpoint();Stream.release();active=false;
        if(live!=null){live.island.hide();live.stopForeground(STOP_FOREGROUND_REMOVE);live.stopSelf();}
        Widget.refresh(context);
    }
    @Override public void onTaskRemoved(Intent intent){finish(this);if(Main.current!=null)Main.current.dispose();super.onTaskRemoved(intent);}
    @Override public void onDestroy(){
        main.removeCallbacks(expire);unregisterReceiver(changes);island.hide();
        session.setActive(false);session.release();live=null;
        getSystemService(NotificationManager.class).cancel(ID);
        super.onDestroy();
    }
}
