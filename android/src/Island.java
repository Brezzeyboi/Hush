package app.hush.player.community;

import android.app.KeyguardManager;
import android.content.Context;
import android.graphics.PixelFormat;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;

final class Island {
    private final Context app;
    private final WindowManager windows;
    private boolean dismissed;
    private LinearLayout pill;
    private TextView title;
    private ImageView art, play;
    private LinearLayout buttons;
    private final Runnable fold=()->expand(false);
    private final Runnable timeout=this::hide;
    Island(Context app){this.app=app;windows=app.getSystemService(WindowManager.class);}
    static boolean enabled(Context app){return app.getSharedPreferences("listening",0).getBoolean("island",false);}
    private int dp(int n){return Math.round(app.getResources().getDisplayMetrics().density*n);}
    private ImageView button(int image,String label,Runnable action){
        ImageView button=new ImageView(app);
        button.setImageResource(image);
        button.setContentDescription(label);
        button.setOnClickListener(v->action.run());
        buttons.addView(button,dp(44),dp(44));return button;
    }
    private void expand(boolean show){
        if(pill==null)return;
        Playback.main.removeCallbacks(fold);
        buttons.setVisibility(show?View.VISIBLE:View.GONE);
        title.setVisibility(show?View.GONE:View.VISIBLE);
        if(show)Playback.main.postDelayed(fold,5200);
    }
    private void dismiss(){dismissed=true;hide();}
    private void build(){
        pill=new LinearLayout(app);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.setBackgroundResource(R.drawable.pill);
        pill.setPadding(dp(9),0,dp(9),0);
        pill.setOnClickListener(v->expand(buttons.getVisibility()!=View.VISIBLE));
        pill.setHapticFeedbackEnabled(false);
        pill.setOnLongClickListener(v->{dismiss();return true;});
        art=new ImageView(app);pill.addView(art,dp(32),dp(32));
        title=new TextView(app);
        title.setMaxWidth(dp(170));title.setPadding(dp(9),0,dp(6),0);
        title.setTextColor(0xffffefd2);title.setSingleLine();title.setEllipsize(TextUtils.TruncateAt.END);
        pill.addView(title);
        buttons=new LinearLayout(app);pill.addView(buttons);
        button(android.R.drawable.ic_media_previous,"Previous",()->Main.command("prev",0));
        play=button(android.R.drawable.ic_media_pause,"Pause",()->Main.command("toggle",0));
        button(android.R.drawable.ic_media_next,"Next",()->Main.command("next",0));
        button(android.R.drawable.ic_menu_close_clear_cancel,"Dismiss",this::dismiss);
        expand(false);
        WindowManager.LayoutParams params=new WindowManager.LayoutParams(-2,dp(48),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
            |WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        params.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;
        params.y=dp(6);
        params.setTitle("Hush music controls");
        try{windows.addView(pill,params);}catch(RuntimeException denied){hide();}
    }
    void refresh(){
        if(!Main.away||dismissed||!enabled(app)||!Settings.canDrawOverlays(app)||
           app.getSystemService(KeyguardManager.class).isKeyguardLocked()||
           !app.getSystemService(PowerManager.class).isInteractive()){hide();return;}
        Playback.main.removeCallbacks(timeout);
        if(pill==null&&Playback.active)build();
        if(pill==null)return;
        if(Playback.cover==null)art.setImageResource(R.drawable.cover);else art.setImageBitmap(Playback.cover);
        title.setText(Playback.song.title);
        play.setImageResource(Playback.active?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play);
        play.setContentDescription(Playback.active?"Pause":"Play");
        if(!Playback.active)Playback.main.postDelayed(timeout,12000);
    }
    void hide(){
        Playback.main.removeCallbacks(fold);Playback.main.removeCallbacks(timeout);
        if(pill!=null)try{windows.removeViewImmediate(pill);}catch(IllegalArgumentException ignored){}
        pill=null;
    }
    void reset(){dismissed=false;hide();}
}
