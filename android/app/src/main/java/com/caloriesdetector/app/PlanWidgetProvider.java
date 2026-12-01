package com.caloriesdetector.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Forge's "Today's plan" widget: the day's workout, its first exercises, and a Start button that
 * opens Forge and clocks in to it. The app writes the plan (in the person's language) whenever it
 * changes; on a new day before the app is opened, it shows only "Open Forge for today's plan".
 */
public class PlanWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "forge_plan_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PlanWidgetProvider.class));
        for (int id : ids) update(context, manager, id);
    }

    static void update(Context context, AppWidgetManager manager, int id) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean fresh = today.equals(p.getString("date", ""));
        boolean rest = p.getBoolean("rest", false);
        boolean done = p.getBoolean("done", false);

        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.plan_widget);
        v.setTextViewText(R.id.plan_kicker, p.getString("kicker", "TODAY"));
        v.setTextViewText(R.id.plan_title, fresh ? p.getString("title", "") : p.getString("labelOpen", "Open Forge for today's plan"));
        v.setTextViewText(R.id.plan_sub, fresh ? p.getString("sub", "") : "");
        v.setTextViewText(R.id.plan_items, fresh ? p.getString("items", "") : "");
        v.setTextViewText(R.id.plan_start, done ? p.getString("labelDone", "Done") : p.getString("labelStart", "Start"));
        v.setViewVisibility(R.id.plan_start, fresh && !rest ? View.VISIBLE : View.GONE);

        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) {
            v.setOnClickPendingIntent(R.id.plan_root, PendingIntent.getActivity(context, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        // Start: open Forge on forge://start-plan, which clocks in to today's plan.
        Intent start = new Intent(Intent.ACTION_VIEW, Uri.parse("forge://start-plan"), context, MainActivity.class);
        start.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.plan_start, PendingIntent.getActivity(context, 2, start, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(id, v);
    }
}
