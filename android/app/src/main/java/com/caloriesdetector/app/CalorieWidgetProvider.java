package com.caloriesdetector.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Forge's home-screen widget: calories left today, eaten and burned, and protein. The app writes
 * the numbers (already in the person's language) whenever they change; a new day shows the full
 * target until the app is opened again.
 */
public class CalorieWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "forge_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CalorieWidgetProvider.class));
        for (int id : ids) update(context, manager, id);
    }

    static void update(Context context, AppWidgetManager manager, int id) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean fresh = today.equals(p.getString("date", ""));
        int target = p.getInt("target", 0);
        int eaten = fresh ? p.getInt("eaten", 0) : 0;
        int burned = fresh ? p.getInt("burned", 0) : 0;
        int left = fresh ? p.getInt("left", target) : target;
        int protein = fresh ? p.getInt("protein", 0) : 0;
        int proteinTarget = p.getInt("proteinTarget", 0);

        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.calorie_widget);
        v.setTextViewText(R.id.widget_left, String.valueOf(Math.abs(left)));
        v.setTextViewText(R.id.widget_left_label, left >= 0 ? p.getString("labelLeft", "kcal left") : p.getString("labelOver", "kcal over"));
        v.setTextViewText(R.id.widget_line, p.getString("labelEaten", "Eaten") + " " + eaten + " · " + p.getString("labelBurned", "Burned") + " " + burned);
        v.setTextViewText(R.id.widget_protein, p.getString("labelProtein", "Protein") + " " + protein + " / " + proteinTarget + " g");
        int budget = Math.max(1, target + burned);
        v.setProgressBar(R.id.widget_progress, 100, Math.min(100, Math.round(eaten * 100f / budget)), false);

        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) {
            PendingIntent pi = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.widget_root, pi);
        }
        manager.updateAppWidget(id, v);
    }
}
