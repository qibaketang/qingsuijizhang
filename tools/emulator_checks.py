"""Android integration checks. Refuses to operate on a physical device, a different AVD or an existing ledger."""
import json, pathlib, subprocess, time, re, os, sys, xml.etree.ElementTree as ET
base=pathlib.Path(__file__).resolve().parent.parent
dev_config=base/".tooling"/"dev-root.txt"
dev_root=pathlib.Path(dev_config.read_text("utf-8-sig").strip()) if dev_config.is_file() else base/".tooling"
adb=dev_root/"sdk/platform-tools/adb.exe"
out=base/'test-results'
out.mkdir(exist_ok=True)
app='cn.qingsui.ledger'
test=app+'.test'
def command(*args,timeout=30,raw=False):
    run=subprocess.run([str(adb),'-P','5068','-s','emulator-5580',*map(str,args)],capture_output=True,timeout=timeout)
    if run.returncode:raise RuntimeError(run.stderr.decode('utf8','replace')[-200:])
    if raw:return run.stdout
    return run.stdout.decode('utf8','replace').strip()
def shell(*args):return command('shell',*args)
def snapshot(name):
    (out/('avd-'+name+'.png')).write_bytes(command('exec-out','screencap','-p',raw=True))
def state():
    return json.loads(command('exec-out','run-as',app,'cat','files/ledger-v1.json'))['state']
def center(node):
    x,y,r,b=map(int,re.findall(r'\d+',node.get('bounds')))
    return ((x+r)//2,(y+b)//2)
def find(text,partial=False,tries=5):
    items=[]
    for _ in range(tries):
        time.sleep(.55)
        dumped=shell('uiautomator','dump','/sdcard/qingsui-test-layout.xml')
        if 'dump' not in dumped.lower():continue
        xml=command('exec-out','cat','/sdcard/qingsui-test-layout.xml')
        if not xml.startswith('<?xml'):continue
        items=[]
        for node in ET.fromstring(xml).iter('node'):
            for k in ['text','content-desc']:
                label=node.get(k,'').strip()
                if not label:continue
                items.append(label[:35])
                if label==text or (partial and text in label):return center(node)
    snapshot('missing')
    raise AssertionError('Missing '+text+' in '+repr(items[:35]))
def tap(text,partial=False):
    x,y=find(text,partial)
    print('tap',text,x,y,flush=True)
    shell('input','tap',x,y)
    time.sleep(.35)
def start():
    shell('am','start','-W','-n',app+'/.MainActivity')
    time.sleep(3)
def home():
    shell('input','keyevent','KEYCODE_HOME')
def fixture(number,pause=2.0):
    ans=shell('am','start','-S','-W','-n',test+'/'+app+'.FixtureActivity','--ei','case',number)
    if 'Error' in ans:raise RuntimeError(ans)
    time.sleep(pause)
def verify_device():
    assert command('emu','avd','name').splitlines()[0]=='Qingsui36'
    assert shell('getprop','ro.build.version.sdk')=='36'
    assert shell('getprop','ro.kernel.qemu')=='1' or shell('getprop','ro.boot.qemu')=='1'
def check():
    verify_device()
    print('verified dedicated emulator',flush=True)
    for apk in ['debug/app-debug.apk','androidTest/debug/app-debug-androidTest.apk']:
        msg=command('install','-t','-r',base/'app/build/outputs/apk'/apk,timeout=90)
        print(msg,flush=True)
        assert 'Success' in msg
    shell('pm','grant',test,'android.permission.POST_NOTIFICATIONS')
    shell('pm','grant',app,'android.permission.POST_NOTIFICATIONS')
    start()
    initial=state()
    if len(initial['records'])>0 and not all(r.get('merchant') in ['小满食堂','清泉咖啡','样例餐厅','青穗咖啡店'] for r in initial['records']):
        raise AssertionError('Nonfixture ledger present, stopping.')
    if not initial['auto']['enabled']:
        snapshot('home')
        tap('设置自动记账')
        tap('启用自动记账')
        tap('同意并继续')
        assert state()['auto']['enabled']
    print('Auto mode consent confirmed',flush=True)
    # These permissions are set only on the clean disposable AOSP test image.
    shell('cmd','notification','allow_listener',app+'/'+app+'.PaymentNotifications')
    time.sleep(1)
    if not state()['auto']['access']:
        shell('am','force-stop',app)
        start()
        tap('设置自动记账')
        tap('付款页辅助识别',True)
        tap('读取付款结果页')
        tap('打开系统设置')
        assert state()['auto']['access']
        shell('input','keyevent','KEYCODE_BACK')
    prior=shell('settings','get','secure','enabled_accessibility_services')
    if prior in ('null','',app+'/'+app+'.ReceiptAccessibility'):
        shell('settings','put','secure','enabled_accessibility_services',app+'/'+app+'.ReceiptAccessibility')
        shell('settings','put','secure','accessibility_enabled','1')
    else:raise AssertionError('Unexpected existing accessibility configuration')
    time.sleep(2)
    home()
    report=[]
    for i in [1,2,3,4,5,6,9]:
        fixture(i,3.5 if i==1 else 2.2)
        st=state()
        status=[(r['cents'],r['type'],r['channel'],r['status']) for r in st['inbox']]
        print('fixture',i,[(r['merchant'],r['cents']) for r in st['records']],status[-3:],flush=True)
        report.append({'fixture':i,'count':len(st['records']),'states':status})
    (out/'emulator-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    start()
    snapshot('paid')
    fixture(7,9)
    snapshot('ocr')
    print('Captured native OCR',flush=True)
    final=state()
    assert any(r['cents']==1680 for r in final['records']),'Notification not recorded'
    assert sum(r['cents']==1680 for r in final['records'])==1,'Duplicate payment'
    assert any(r['cents']==2540 for r in final['records']),'Accessibility reader'
    assert any(r['cents']==520 and r['type']=='in' for r in final['records']),'Refund'
    assert not any(r['cents'] in [9999,300000,100,200] for r in final['records']),'False positive'
    assert sum(r['cents']==1680 for r in final['inbox'])==1,'Duplicate capture was not suppressed'
    assert any(r['status']=='pending' for r in final['inbox']),'Ambiguity not flagged'
    print('All Android background checks passed.',flush=True)
if __name__=='__main__':check()
