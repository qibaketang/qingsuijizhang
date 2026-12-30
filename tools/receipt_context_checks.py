"""Foreground and quiet-mode regression tests. Synthetic Qingsui36 lab only."""
from receipt_sequence_checks import *
from contextlib import contextmanager

verify_device()
key='enabled_accessibility_services'
def enabled():
    return shell('settings','get','secure',key)
assert enabled() in ('','null')
assert 'DEBUGGABLE' in shell('dumpsys','package',lab)
past=[3708,4280,1380,4020,888,3670,3370,126378,5875]
def prices():
    return [b['cents'] for b in read()['records']]
cycle=(len(prices())-len(past))//2
assert cycle>=0
past+=[4721,20300]*cycle
assert prices() in (past,past+[4721])
assert counts()==(len(prices()),len(prices()))
assert read()['auto']['access'] and read()['auto']['details']
assert read()['auto']['wxOcr'] and read()['auto']['aliOcr']
fixtureApk=base/'app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk'
version=json.loads((base/'package.json').read_text('utf8'))['version']
suffix=version.replace('.','')
report=out/('context-'+suffix+'.json')

def deploy():
    home()
    for file in [apk,fixtureApk]:
        assert 'Success' in command('install','-r','-t',file,timeout=90)
    assert 'versionName='+version in shell('dumpsys','package',lab)

@contextmanager
def connected():
    verify_device()
    assert enabled() in ('','null')
    try:
        home()
        shell('settings','put','secure',key,access)
        shell('settings','put','secure','accessibility_enabled','1')
        time.sleep(2)
        assert enabled()==access
        yield
    finally:
        home()
        if enabled()==access:
            shell('settings','delete','secure',key)
            shell('settings','put','secure','accessibility_enabled','0')
        assert enabled() in ('','null')

def flags():
    pid=shell('pidof',lab)
    assert pid.isdigit()
    return shell('logcat','-d','-v','raw','--pid',pid,'-s','QingsuiCheck:I').splitlines()

def page(n,source=ali):
    home()
    time.sleep(.48)
    assert not has()
    before=len(flags())
    if n in (86,88):
        target=source+'/'+app+'.XRiverActivity'
        result=shell('am','start','-S','-W','-n',target,'--ei','case',n,'--ei','sequence',cycle)
        assert 'Error' not in result
    else:fixture(n,source,'XRiverActivity' if source==ali else 'MMWebViewUI')
    return before

def quiet(n,source=ali):
    old=counts()
    i=page(n,source)
    time.sleep(3.4)
    events=flags()[i:]
    assert not {'review_shown','action_shown','image_requested'}.intersection(events),(n,events)
    assert not has() and not has('识别此账单') and counts()==old,n
    print('PASS silent',n,flush=True)

def painted():
    # WebView signals ready before the compositor necessarily presents its
    # first frame. Wait for the actual mint confirmation button in this
    # debug-only, fixed 780-by-1688 emulator, not just the JS bridge callback.
    frame=command('exec-out','screencap',raw=True)
    w,h=[int.from_bytes(frame[i:i+4],'little') for i in (0,4)]
    assert (w,h)==(780,1688)
    head=len(frame)-w*h*4
    assert 12<=head<=32
    px=head+(w*1517+498)*4
    r,g,b=frame[px:px+3]
    return 100<g<210 and g>r+22 and b>r+15

def wait_ready(i,n):
    end=time.monotonic()+11
    while time.monotonic()<end:
        events=flags()[i:]
        if 'review_ready' in events and has():
            assert 'action_shown' not in events and events.count('review_shown')==1,(n,events)
            time.sleep(.4)
            if not painted():continue
            snapshot(suffix+'-context-'+str(n))
            return events
        time.sleep(.14)
    snapshot(suffix+'-context-fail-'+str(n))
    raise AssertionError((n,flags()[i:]))

def press_review(confirm=False):
    # Android's input tap can send DOWN and UP with identical timestamps.
    # Model one short, stationary finger press. Do not retry a tap on a wallet.
    x=572 if confirm else 185
    shell('input','swipe',x,1522,x,1522,110)
    window(False)
    time.sleep(.65)

def preview(n,source=ali):
    old=counts()
    i=page(n,source)
    if n in (93,97):
        time.sleep(1.1)
        shell('input','tap',340,290)
    events=wait_ready(i,n)
    assert events.count('image_requested')<=1
    if n==90:
        assert 'form_choices' in events
        shell('input','tap',603,947)
        time.sleep(.7)
        snapshot(suffix+'-context-selected')
    if n==91:assert 'form_merchant' in events
    if n in (21,97,98):assert 'form_filled' in events and events.count('image_requested')==1
    press_review()
    if n==94:
        shell('input','tap',370,724)
        time.sleep(3)
    time.sleep(.85)
    assert counts()==old and not has() and not has('识别此账单'),n
    assert flags()[i:].count('review_shown')==1,n
    print('PASS editable and cancelled',n,flush=True)

def preference(name,on):
    verify_device()
    assert enabled() in ('','null')
    home()
    shell('am','force-stop',lab)
    host()
    tap('我的')
    tap('自动记账',True)
    quick=name=='showQuick'
    tap('付款页辅助识别' if quick else '偏好设置',True)
    label='显示「识别此账单」悬浮按钮' if quick else '付款成功时直接入账'
    find(label,True)
    if bool(read()['auto'].get(name))!=on:
        tap(label,True)
        time.sleep(.62)
        assert bool(read()['auto'].get(name))==on,name
    snapshot(suffix+'-'+name+str(int(on)))
    home()

def toggles():
    try:
        preference('showQuick',True)
        with connected():
            start=page(34,wx)
            window(True,'识别此账单',wait=7)
            assert not has() and 'image_requested' not in flags()[start:]
            snapshot(suffix+'-optional-action')
            shell('input','tap',655,1070)
            window()
            assert 'form_filled' in flags()[start:]
            press_review()
    finally:
        preference('showQuick',False)
    with connected():
        quiet(34,wx)
    try:
        preference('direct',False)
        with connected():preview(87)
    finally:
        preference('direct',True)
    print('PASS optional action on/off, direct payment off/on',flush=True)

def missing_click():
    # A synchronously detached button can lose its click announcement.
    # With no heading, no click and an empty tree, require an explicit action.
    tile=lab+'/'+app+'.ReceiptTile'
    assert lab not in shell('settings','get','secure','sysui_qs_tiles')
    old=counts()
    with connected():
        start=page(93)
        time.sleep(1.0)
        shell('input','tap',340,290)
        time.sleep(3)
        if 'fixture_detail_click' in flags()[start:]:
            wait_ready(start,93)
            press_review()
            print('PASS system delivered the click',flush=True)
            return
        assert not has() and not has('识别此账单') and 'image_requested' not in flags()[start:]
        try:
            shell('cmd','statusbar','add-tile',tile)
            time.sleep(.8)
            shell('cmd','statusbar','expand-settings')
            time.sleep(1.7)
            shell('cmd','statusbar','click-tile',tile)
            events=wait_ready(start,93)
            assert events.count('image_requested')==1 and 'form_filled' in events
            press_review()
        finally:
            shell('cmd','statusbar','remove-tile',tile)
            shell('cmd','statusbar','collapse')
        assert counts()==old
        print('PASS no implicit capture when click is lost, manual tile works',flush=True)

def save():
    with connected():
        if prices()==past:
            start=page(86)
            time.sleep(.93)
            assert not has() and prices()==past
            shell('input','tap',351,408)
            wait_count(len(past)+1)
            time.sleep(5)
            assert prices()==past+[4721] and read()['records'][-1]['merchant']=='星河茶室'
            assert not has() and 'action_shown' not in flags()[start:]
            print('PASS one direct payment, live updates did not replay',flush=True)
        if prices()==past+[4721]:
            start=page(88)
            wait_ready(start,88)
            press_review(True)
            wait_count(len(past)+2)
        assert prices()==past+[4721,20300]
        for r in [read()['records'][-1],read()['inbox'][-1]]:
            assert r['cents']==20300 and r['discount']==500 and r['merchant']=='柳溪手作'
            assert r['note']=='拼图' and r['time']=='13:24' and r['date']=='2026-12-19'
        quiet(88)
        start=page(86)
        time.sleep(1)
        shell('input','tap',351,408)
        time.sleep(4)
        assert not has() and counts()==(len(past)+2,)*2 and 'review_shown' not in flags()[start:]
        print('PASS save, reopen, duplicate payment suppressed',flush=True)

if __name__=='__main__':
    action=sys.argv[1] if len(sys.argv)>1 else 'all'
    deploy()
    if action=='toggle':
        toggles()
    elif action=='tile':
        missing_click()
    elif action in ('preview','wechat'):
        with connected():
            for n in sys.argv[2:]:preview(int(n),wx if action=='wechat' else ali)
    else:
        assert read()['auto']['direct'] and not read()['auto'].get('showQuick')
        negative=[80,81,82,83,34,35,85,92,96,26,42,17,64,65,66,67,70,75,76,77]
        positive=[88,89,90,84,95,91,94,97,98,69,72,37,40,41,99,100]
        previous=[11,12,21,27,38,39]
        with connected():
            for case in negative:quiet(case)
            for case in positive:preview(case)
            for case in previous:preview(case,wx)
        missing_click()
        toggles()
        save()
        assert enabled() in ('','null') and read()['auto']['direct'] and not read()['auto'].get('showQuick')
        data=dict(version=version,sha256=hashlib.sha256(apk.read_bytes()).hexdigest(),
            quiet=negative,review=positive,wx=previous,automatic=4721,confirmed=20300,
            discount=500,initial=len(past),total=len(prices()),serviceRestored=True,optionalButton=True)
        report.write_text(json.dumps(data,indent=2),'utf8')
