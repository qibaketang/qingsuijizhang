package cn.qingsui.ledger;

import cn.qingsui.ledger.ReceiptDiagnostics.*;
import java.util.EnumSet;
import java.util.concurrent.atomic.AtomicLong;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class ReceiptDiagnosticsTest {
    private final AtomicLong ms=new AtomicLong(5000);
    private int writes;
    private final ReceiptDiagnostics d=new ReceiptDiagnostics(ms::get,()->writes++);
    private JSONArray rows()throws Exception{return d.history().getJSONArray("rows");}

    @Test public void offByDefaultAndHardDeadline()throws Exception{
        Trace before=d.begin(Source.WX,Entry.CLICK);
        before.mark(Step.IMAGE_REQUEST);
        assertFalse(before.live());
        assertEquals(0,writes);
        d.start();
        Trace first=d.begin(Source.ALI,Entry.WINDOW);
        assertTrue(first.live());
        before.mark(Step.DETAIL);
        ms.addAndGet(ReceiptDiagnostics.DURATION-1);
        first.mark(Step.REVIEW);
        assertEquals(1,d.report(false,true).getInt("remaining"));
        ms.incrementAndGet();
        int count=writes;
        first.mark(Step.SAVED);
        d.begin(Source.WX,Entry.CONTENT);
        assertFalse(first.live());
        assertEquals(count,writes);
        assertEquals(1,rows().length());
        assertEquals(2,rows().getJSONObject(0).getJSONArray("flow").length());
    }
    @Test public void isolatedCallbacksAndClear()throws Exception{
        d.start();
        Trace a=d.begin(Source.ALI,Entry.CLICK);
        ms.addAndGet(70);
        Trace b=d.begin(Source.WX,Entry.NOTIFICATION);
        ms.addAndGet(8);
        a.mark(Step.IDENTITY);
        b.mark(Step.KNOWN);
        assertEquals(78,rows().getJSONObject(1).getJSONArray("flow").getJSONArray(1).getInt(1));
        assertEquals(8,rows().getJSONObject(0).getJSONArray("flow").getJSONArray(1).getInt(1));
        d.stop();
        assertFalse(b.live());
        assertEquals(2,rows().length());
        d.start();
        a.mark(Step.CHANGED);
        b.mark(Step.ERROR);
        assertEquals(0,rows().length());
        Trace fresh=d.begin(Source.LOCAL,Entry.TEST);
        assertEquals(1,rows().getJSONObject(0).getInt("id"));
        d.clear();
        fresh.mark(Step.READY);
        assertEquals(0,rows().length());
        assertEquals("",d.history().getString("started"));
        assertFalse(d.active());
    }
    @Test public void boundsAndPhaseCoalescing()throws Exception{
        d.start();
        Trace evicted=d.begin(Source.LOCAL,Entry.SERVICE);
        for(int i=0;i<42;i++)d.begin(Source.WX,Entry.WINDOW);
        assertFalse(evicted.live());
        Trace last=d.begin(Source.ALI,Entry.CLICK);
        for(int i=0;i<60;i++)last.mark(i%2==0?Step.WAIT:Step.EMPTY);
        last.mark(Step.REVIEW);
        last.mark(Step.REVIEW);
        assertEquals(40,rows().length());
        assertEquals(5,rows().getJSONObject(39).getInt("id"));
        JSONArray flow=rows().getJSONObject(0).getJSONArray("flow");
        assertEquals(20,flow.length());
        assertEquals("START",flow.getJSONArray(0).getString(0));
        assertEquals("EMPTY",flow.getJSONArray(18).getString(0));
        assertEquals("REVIEW",flow.getJSONArray(19).getString(0));
    }
    @Test public void sanitizedHistorySurvivesRestartStopped()throws Exception{
        String sentinel="untrusted.private.marker";
        d.start();
        Trace t=d.begin(Source.of(sentinel),Entry.WINDOW);
        EnumSet<Signal> fields=ReceiptGate.signals("账单详情\n"+sentinel+"\n-21.50\n支付成功\n付款方式 余额\n交易单号 SYNTHETIC88888");
        assertTrue(fields.containsAll(EnumSet.of(Signal.TITLE,Signal.AMOUNT,Signal.STATUS)));
        t.observe(12,fields);
        t.observe(-1,EnumSet.of(Signal.TIME));
        assertEquals(12,rows().getJSONObject(0).getInt("nodes"));
        String saved=d.history().toString();
        for(String value:new String[]{sentinel,"21.50","SYNTHETIC88888","余额","账单详情"})
            assertFalse(saved.contains(value));
        ReceiptDiagnostics restored=new ReceiptDiagnostics(ms::get,()->fail("cannot write during restore"));
        restored.restore(d.history().put("raw",sentinel).toString());
        assertFalse(restored.active());
        assertEquals(saved,restored.history().toString());
        assertFalse(restored.report(true,false).toString().contains(sentinel));
        assertTrue(restored.report(true,false).getBoolean("screenConnected"));
        assertFalse(restored.report(true,false).getBoolean("notificationConnected"));
    }
    @Test public void rejectsUnexpectedValues()throws Exception{
        d.start();
        d.begin(Source.ALI,Entry.IMAGE);
        for(String value:new String[]{"{}", "not JSON", d.history().toString().replace("IMAGE","raw.user.value")}){
            ReceiptDiagnostics restored=new ReceiptDiagnostics(ms::get,()->{});
            restored.restore(value);
            assertEquals(0,restored.history().getJSONArray("rows").length());
        }
    }
    @Test public void manualFormOnlyUsesPresenceFlags()throws Exception{
        d.form(true,true,true,true,true);
        assertEquals(0,writes);
        d.start();
        d.form(false,true,false,true,true);
        JSONObject row=rows().getJSONObject(0);
        assertEquals("FORM",row.getString("entry"));
        assertEquals(2,row.getJSONArray("fields").length());
        assertEquals("CHOICES",row.getJSONArray("flow").getJSONArray(1).getString(0));
        assertEquals("FORM_OPEN",row.getJSONArray("flow").getJSONArray(2).getString(0));
    }
    @Test public void gateDiagnosticsAreReadOnly()throws Exception{
        ReceiptGate gate=new ReceiptGate();
        gate.manual("test",123,1000);
        assertTrue(gate.canCheck(1001));
        assertEquals(Step.EXPIRED,gate.inactiveReason(5801));
        assertTrue(gate.startCheck(1001));
        assertEquals(Step.LIMIT_REACHED,gate.inactiveReason(1002));
        gate.consume("detail");
        assertEquals(Step.CONSUMED,gate.inactiveReason(1003));
        assertFalse(gate.startCheck(1003));
    }
}
