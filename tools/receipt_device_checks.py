"""End-to-end receipt regression. Uses only the disposable Qingsui36 AVD and synthetic test packages."""
import json,sys,time
import emulator_checks as avd
from emulator_checks import app,base,out,command,shell,state,start,tap,verify_device,snapshot,home
wx=app+'.wxtest'
ali=app+'.test'
report=[]
def seen():
    return 'ty=ACCESSIBILITY_OVERLAY' in shell('dumpsys','window','windows')
def await_sheet(show=True,seconds=6):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        if seen()==show:
            if show:time.sleep(.65)
            return
        time.sleep(.32)
    snapshot('receipt-missing')
    raise AssertionError('Review window expected '+str(show))
def money(cents):
    s=state()
    return len([r for r in s['records'] if r['cents']==cents]),len([r for r in s['inbox'] if r['cents']==cents])
def log(title):
    s=state()
    line={'case':title,'booked':len(s['records']),'inbox':len(s['inbox']),'sheet':seen()}
    report.append(line)
    (out/'receipt-device-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(line,flush=True)
def fixture(n,delay=2.35,pkg=wx):
    avd.test=pkg
    avd.fixture(n,delay)
def touch(x,y):
    assert seen()
    shell('input','tap',x,y)
    time.sleep(.55)
def close():
    touch(191,1521)
    await_sheet(False)
def add():
    touch(573,1521)
    await_sheet(False)
def ready(reinstall=False):
    verify_device()
    valid={1680,2540,520,1380,3670,4280,888,1250,2980,2135,5500,8098,2761,3250,4020,2843,975,7930}
    probe=state()
    assert all(r['cents'] in valid and r.get('app') in ('ali','wx') for r in probe['records']),"Non-fixture records found"
    if reinstall:
        print(command('install','-r','-t',base/'app/build/outputs/apk/debug/app-debug.apk',timeout=90))
        print(command('install','-r','-t',base/'.tooling/fixture-wx.apk',timeout=90))
        print(command('install','-r','-t',base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk',timeout=90))
        shell('pm','grant',wx,'android.permission.POST_NOTIFICATIONS')
        shell('pm','grant',ali,'android.permission.POST_NOTIFICATIONS')
        shell('pm','grant',app,'android.permission.POST_NOTIFICATIONS')
        start()
        shell('cmd','notification','allow_listener',app+'/'+app+'.PaymentNotifications')
        prior=shell('settings','get','secure','enabled_accessibility_services')
        assert prior in ('null','',app+'/'+app+'.ReceiptAccessibility'),prior
        shell('settings','put','secure','enabled_accessibility_services',app+'/'+app+'.ReceiptAccessibility')
        shell('settings','put','secure','accessibility_enabled','1')
        time.sleep(2)
    assert state()['auto']['access'] and state()['auto']['enabled']
def exercise():
    # A receipt with no old ledger entry. Newly loaded ads must never reopen a dismissed sheet.
    starting=state()
    fixture(11)
    await_sheet()
    assert starting==state()
    snapshot('wx-confirm')
    log('WeChat detail prefills one sheet, no write')
    close()
    assert starting==state()
    time.sleep(3)
    assert not seen()
    assert starting==state()
    log('cancel, transient refresh')
    fixture(12)
    await_sheet()
    snapshot('wx-split')
    assert state()==starting
    add()
    assert money(2980)==(1,1)
    bill=next(r for r in state()['records'] if r['cents']==2980)
    assert bill['merchant']=='清泉自来水有限公司' and bill['category']=='居家生活-水费',bill
    log('reopen, split sign and decimal, save')
    fixture(11)
    assert not seen() and money(2980)==(1,1)
    log('booked detail suppressed')
    for i in [13,14,15,16,17,26]:
        fixture(i)
        log('event '+str(i))
        assert not seen(),i
    assert money(1380)==(1,1),'ordinary WeChat notification + matching result'
    assert money(3670)==(1,1),'MessagingStyle notification'
    assert money(66788)==(0,0) and money(99998)==(0,0),'chat or old message'
    fixture(19,1.4)
    assert money(4280)==(0,0) and not seen()
    tap('确认付款')
    time.sleep(3.3)
    snapshot('wx-result')
    assert money(4280)==(1,1),money(4280)
    log('real transition to result in same window')
    fixture(20,1.25)
    await_sheet()
    assert money(1250)==(0,0)
    time.sleep(5)
    assert money(1250)==(1,1)
    snapshot('wx-late-notification')
    close()
    assert money(1250)==(1,1)
    log('late notification supersedes open proposal')
    fixture(23,pkg=ali)
    await_sheet()
    snapshot('ali-history')
    close()
    assert money(5500)==(0,0)
    log('Alipay historical detail cancelled')
    fixture(24);fixture(25)
    assert money(888)==(2,2)
    log('two equal payments with separate order IDs')
    assert all(i['status']!='duplicate' for i in state()['inbox'])
    print('Receipt integration checks passed.',flush=True)

if __name__=='__main__':
    ready('--install' in sys.argv)
    try:exercise()
    except Exception:
        snapshot('receipt-test-error')
        log('failure')
        raise
