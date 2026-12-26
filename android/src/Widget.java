package app.hush.player.community;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;

public final class Widget extends AppWidgetProvider {
    static PendingIntent open(Context app){
        return PendingIntent.getActivity(app,0,new Intent(app,Main.class),PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent control(Context app,String action){
        return PendingIntent.getBroadcast(app,0,new Intent(app,Widget.class).setAction(action),PendingIntent.FLAG_IMMUTABLE);
    }
    static void refresh(Context app){
        AppWidgetManager widgets=AppWidgetManager.getInstance(app);
        ComponentName component=new ComponentName(app,Widget.class);
        if(widgets.getAppWidgetIds(component).length==0)return;
        RemoteViews views=new RemoteViews(app.getPackageName(),R.layout.player);
        if(Playback.song!=null)views.setTextViewText(R.id.title,Playback.song.title+"\n"+Playback.song.artist);
        if(Playback.cover!=null)views.setImageViewBitmap(R.id.cover,Playback.cover);
        else views.setImageViewResource(R.id.cover,R.drawable.cover);
        views.setImageViewResource(R.id.play,Playback.active?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play);
        views.setOnClickPendingIntent(R.id.root,open(app));
        views.setOnClickPendingIntent(R.id.play,control(app,"toggle"));
        views.setOnClickPendingIntent(R.id.prev,control(app,"prev"));
        views.setOnClickPendingIntent(R.id.next,control(app,"next"));
        widgets.updateAppWidget(component,views);
    }
    @Override public void onUpdate(Context context,AppWidgetManager manager,int[] ids){refresh(context);}
    @Override public void onReceive(Context app,Intent intent){
        String action=intent.getAction();
        if("toggle".equals(action)||"prev".equals(action)||"next".equals(action)){
            if(Main.current!=null)Main.command(action,0);
            else app.startActivity(new Intent(app,Main.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }else super.onReceive(app,intent);
    }
}
