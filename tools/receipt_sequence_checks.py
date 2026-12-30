"""Synthetic Android 16 tests alongside, never inside, the signed ledger."""
from emulator_checks import (app,base,out,shell,verify_device,command,find,snapshot,tap,home)
import time,sys,json,hashlib
verify_device()
lab=app+'.receiptlab'
wx,ali=app+'.wxtest',app+'.test'
access=lab+'/'+app+'.ReceiptAccessibility'
notifier=lab+'/'+app+'.PaymentNotifications'
apk=base/'.tooling/receipt-fixture-build/outputs/apk/debug/app-debug.apk'
def host():
    shell('am','start','-W','-n',lab+'/'+app+'.MainActivity')
    time.sleep(2)
def read():
    return json.loads(command('exec-out','run-as',lab,'cat','files/ledger-v1.json'))['state']
def counts():
    d=read()
    return len(d['records']),len(d['inbox'])
def prepare():
    assert shell('settings','get','secure','enabled_accessibility_services') in ('null','',access)
    for p in [apk,base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk']:
        assert 'Success' in command('install','-r','-t',p,timeout=90)
    assert shell('pm','path',wx)
    assert 'DEBUGGABLE' in shell('dumpsys','package',lab)
    shell('pm','grant',lab,'android.permission.POST_NOTIFICATIONS')
    shell('pm','grant',ali,'android.permission.POST_NOTIFICATIONS')
    shell('pm','grant',wx,'android.permission.POST_NOTIFICATIONS')
    host()
    assert not read()['records']
    if not read()['auto']['enabled']:
        tap('设置自动记账')
        tap('启用自动记账')
        tap('同意并继续')
        assert read()['auto']['enabled']
    shell('cmd','notification','allow_listener',notifier)
    shell('am','force-stop',lab)
    host()
    tap('设置自动记账')
    tap('付款页辅助识别',True)
    if not read()['auto']['access']:
        tap('读取付款结果页')
        tap('打开系统设置')
        assert read()['auto']['access']
        shell('input','keyevent','KEYCODE_BACK')
        time.sleep(.8)
    shell('settings','put','secure','enabled_accessibility_services',access)
    shell('settings','put','secure','accessibility_enabled','1')
    time.sleep(2)
    for i,(key,label) in enumerate([('wxOcr','微信单次补识别'),('aliOcr','支付宝单次补识别')]):
        shell('input','swipe',330,1400,330,630,380)
        time.sleep(.7)
        if not read()['auto'][key]:
            tap(label,True)
            tap('同意开启',True)
            assert read()['auto'][key]
    home()
    print('PASS initialized isolated Qingsui36 test application',flush=True)
def fixture(n,pkg=ali,cls='FixtureActivity'):
    result=shell('am','start','-S','-W','-n',pkg+'/'+app+'.'+cls,'--ei','case',n)
    assert 'Error' not in result,result[:120]
def has(title='核对账单'):
    return title in shell('dumpsys','window','windows')
def window(show=True,title='核对账单',wait=7):
    end=time.monotonic()+wait
    while time.monotonic()<end:
        if has(title)==show:
            if show:time.sleep(1.8)
            return
        time.sleep(.2)
    snapshot('sequence-failure')
    raise AssertionError(title+' expected '+str(show))
def close(confirm=False):
    assert has()
    shell('input','tap',572 if confirm else 185,1522)
    window(False)
    time.sleep(.65)
def wait_count(n):
    until=time.monotonic()+8
    while time.monotonic()<until:
        if counts()==(n,n):return
        time.sleep(.35)
    raise AssertionError('count: '+str(counts())+' expected '+str(n))
def check_suite():
    assert 'versionName=1.1.6' in shell('dumpsys','package',lab)
    s=read()['auto']
    assert all(s[key] for key in ['enabled','access','wxOcr','aliOcr','details'])
    assert counts()==(0,0)
    fixture(54)
    tap('查看交易明细')
    window()
    snapshot('sequence-first')
    close()
    assert counts()==(0,0)
    tap('返回全部账单')
    time.sleep(.7)
    tap('查看转账凭证')
    window()
    snapshot('sequence-second')
    close(True)
    wait_count(1)
    entry=read()['records'][0]
    assert entry['merchant']=='枫叶花店' and entry['cents']==3708 and entry['type']=='in'
    print('PASS first detail cancelled, second detail committed in one Activity',flush=True)
    fixture(54)
    tap('查看转账凭证')
    time.sleep(3)
    assert not has() and counts()==(1,1)
    fixture(19,wx)
    time.sleep(.8)
    assert counts()==(1,1)
    tap('确认付款')
    wait_count(2)
    assert read()['records'][-1]['cents']==4280
    time.sleep(3)
    assert not has() and counts()==(2,2)
    print('PASS repeated detail ignored, payment action recorded just once',flush=True)
def more():
    assert counts()==(2,2)
    fixture(13,wx)
    wait_count(3)
    fixture(14,wx)
    time.sleep(3)
    assert counts()==(3,3) and not has()
    assert read()['records'][-1]['cents']==1380
    for n in [26,42,17]:
        fixture(n,wx)
        time.sleep(2)
        assert not has() and not has('识别此账单') and counts()==(3,3)
    print('PASS duplicate notification + result, ignored protected, pending and list screens',flush=True)
    for n,pkg in [(34,wx),(34,ali),(35,wx),(37,ali),(38,wx),(39,wx),(40,ali),(41,ali)]:
        t=time.monotonic()
        fixture(n,pkg,'MMWebViewUI')
        if n in (34,35):
            window(True,'识别此账单')
            assert counts()==(3,3) and not has()
            snapshot('sequence-button-'+str(n)+'-'+pkg.split('.')[-1])
            shell('input','tap',655,1070)
        window()
        snapshot('sequence-review-'+str(n)+'-'+pkg.split('.')[-1])
        assert counts()==(3,3)
        close()
        assert not has('识别此账单') and counts()==(3,3)
        print('PASS cancel',n,pkg.split('.')[-1],round(time.monotonic()-t,2),flush=True)
    home()
    (out/'sequence-report.json').write_text(json.dumps(dict(version='1.1.6',sha256=hashlib.sha256(apk.read_bytes()).hexdigest(),
        cancelNoWrite=True,sameWindow=3708,action=4280,notification=1380,ignored=3,more=8),indent=2),'utf8')
def disconnect():
    assert shell('settings','get','secure','enabled_accessibility_services')==access
    shell('settings','delete','secure','enabled_accessibility_services')
    shell('settings','put','secure','accessibility_enabled','0')
    shell('cmd','notification','disallow_listener',notifier)
    shell('am','force-stop',lab)
if __name__=='__main__':
    step=sys.argv[1] if len(sys.argv)>1 else 'all'
    if step in ('all','prepare'):prepare()
    if step in ('all','test','suite'):check_suite()
    if step in ('all','test','more'):more()
    if step in ('all','test','disconnect'):disconnect()
