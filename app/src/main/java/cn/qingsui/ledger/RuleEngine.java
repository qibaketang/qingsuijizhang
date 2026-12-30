package cn.qingsui.ledger;

import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.ScriptableObject;
import org.mozilla.javascript.Scriptable;

/** The app never evaluates transaction text as code. Only the packaged script runs. */
final class RuleEngine {
    private final Scriptable scope;
    private final Function run;

    RuleEngine(String source) {
        Context cx = enter();
        try {
            scope = cx.initSafeStandardObjects();
            cx.evaluateString(scope, source, "ledger.js", 1, null);
            Scriptable api = (Scriptable) ScriptableObject.getProperty(scope, "LedgerCore");
            run = (Function) ScriptableObject.getProperty(api, "processJSON");
        } finally { Context.exit(); }
    }
    private static Context enter() {
        Context cx = Context.enter();
        cx.setOptimizationLevel(-1);
        cx.setLanguageVersion(Context.VERSION_ES6);
        cx.setClassShutter(name -> false);
        return cx;
    }
    synchronized String process(String state, String event) {
        Context cx = enter();
        try { return Context.toString(run.call(cx, scope, scope, new Object[]{state, event})); }
        finally { Context.exit(); }
    }
}
