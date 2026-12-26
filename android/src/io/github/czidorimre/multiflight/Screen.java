package io.github.czidorimre.multiflight;

import android.graphics.Rect;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;

import java.util.Collections;
import java.util.List;

/**
 * Full screen on every Android since 8. The app is built against the library of Android 6, the last one that
 * Debian and Ubuntu ship, so everything newer is looked up by name.
 */
final class Screen {
    private Screen() { }

    /** lets the picture reach the edge with the camera hole in it */
    static void underTheCamera(Window w) {
        if (Build.VERSION.SDK_INT < 28) return;
        try {
            WindowManager.LayoutParams p = w.getAttributes();
            // short edges on Android 9 and 10, always from 11 on
            WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, Build.VERSION.SDK_INT >= 30 ? 3 : 1);
            w.setAttributes(p);
        } catch (ReflectiveOperationException e) {
            // a black strip next to the camera then
        }
    }

    /** hides the status bar and the navigation bar. A swipe from the edge shows them for a moment */
    @SuppressWarnings("deprecation")
    static void hideBars(Window w) {
        View d = w.getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                Window.class.getMethod("setDecorFitsSystemWindows", boolean.class).invoke(w, false);
                Object c = Window.class.getMethod("getInsetsController").invoke(w);
                Class<?> k = Class.forName("android.view.WindowInsetsController");
                k.getMethod("setSystemBarsBehavior", int.class).invoke(c, 2);
                k.getMethod("hide", int.class).invoke(c, type("systemBars"));
                return;
            } catch (ReflectiveOperationException | NullPointerException e) {
                // the old way below still works there
            }
        }
        d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    /** height of the on-screen keyboard in pixels, 0 while it is closed */
    @SuppressWarnings("deprecation")
    static int keyboard(WindowInsets in) {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                Object i = WindowInsets.class.getMethod("getInsets", int.class).invoke(in, type("ime"));
                return i.getClass().getField("bottom").getInt(i);
            } catch (ReflectiveOperationException e) {
                return 0;
            }
        }
        return in.getSystemWindowInsetBottom() > in.getStableInsetBottom() ? in.getSystemWindowInsetBottom() : 0;
    }

    /** keeps the back gesture off the left and right edge, or gives it back */
    static void holdEdges(View v, boolean on) {
        if (Build.VERSION.SDK_INT < 29) return;
        List<Rect> all = on ? Collections.singletonList(new Rect(0, 0, v.getWidth(), v.getHeight())) : Collections.<Rect>emptyList();
        try {
            View.class.getMethod("setSystemGestureExclusionRects", List.class).invoke(v, all);
        } catch (ReflectiveOperationException e) {
            // the gesture stays then
        }
    }

    private static Object type(String name) throws ReflectiveOperationException {
        return Class.forName("android.view.WindowInsets$Type").getMethod(name).invoke(null);
    }
}
