"""One-shot WebView checks on the dedicated synthetic AVD. No personal phone."""
from receipt_context_checks import *

verify_device()
assert enabled() in ('','null')
assert not read()['auto'].get('showQuick') and read()['auto']['direct']
wx_apk=base/'.tooling'/('fixture-wx-'+suffix+'.apk')
label='微信无文字网页识别'

def switch(on):
    verify_device()
    assert enabled() in ('','null')
    if bool(read()['auto'].get('wxBlankOcr'))==on:return
    home()
    shell('am','force-stop',lab)
    host()
    tap('我的')
    tap('自动记账',True)
    tap('付款页辅助识别',True)
    time.sleep(.8)
    shell('input','swipe',350,1390,350,430,440)
    time.sleep(.95)
    x,y=find(label)
    assert 130<y<1550
    snapshot(suffix+'-blank-before-'+str(int(on)))
    tap(label)
    if on:
        find('开启微信无文字网页识别？',True)
        assert not read()['auto'].get('wxBlankOcr')
        snapshot(suffix+'-blank-consent')
        tap('同意开启',True)
    time.sleep(.7)
    assert bool(read()['auto'].get('wxBlankOcr'))==on
    assert read()['auto']['wxOcr'] and read()['auto']['aliOcr']
    home()
    print('PASS switched',on,flush=True)

def ignored_image(n):
    old=counts()
    first=page(n,wx)
    until=time.monotonic()+9
    while time.monotonic()<until:
        events=flags()[first:]
        if 'wx_not_detail' in events or 'ocr_empty' in events:break
        assert 'review_shown' not in events,(n,events)
        time.sleep(.25)
    time.sleep(.95)
    events=flags()[first:]
    assert events.count('image_requested')==1 and 'wx_not_detail' in events,(n,events)
    assert not {'review_shown','action_shown','wx_detail_ready'}.intersection(events),(n,events)
    assert not has() and not has('识别此账单') and counts()==old
    print('PASS ignored one image, no prompt',n,flush=True)

def reviewed_image(n):
    old=counts()
    first=page(n,wx)
    events=wait_ready(first,n)
    assert events.count('image_requested')==1 and events.count('wx_detail_ready')==1,(n,events)
    assert 'form_filled' in events and 'action_shown' not in events
    press_review()
    time.sleep(3)
    events=flags()[first:]
    assert events.count('image_requested')==1 and events.count('review_shown')==1
    assert counts()==old and not has() and not has('识别此账单')
    print('PASS one image and one editable review, cancelled',n,flush=True)

if __name__=='__main__':
    old=counts()
    deploy()
    assert 'Success' in command('install','-r','-t',wx_apk,timeout=90)
    assert 'DEBUGGABLE' in shell('dumpsys','package',wx)
    switch(False)
    with connected():
        quiet(106,wx)
        preview(101,wx)
    try:
        switch(True)
        with connected():
            reviewed_image(34)
            reviewed_image(106)
            for n in (102,105,107):ignored_image(n)
            for n in (80,81,92,103,104):quiet(n,wx)
            quiet(34,ali)
            preview(11,wx)
    finally:
        switch(False)
    with connected():
        quiet(106,wx)
    assert old==counts() and enabled() in ('','null')
    assert not read()['auto'].get('wxBlankOcr') and not read()['auto'].get('showQuick')
    assert read()['auto']['wxOcr'] and read()['auto']['aliOcr'] and read()['auto']['direct']
    result=dict(sha256=hashlib.sha256(apk.read_bytes()).hexdigest(),restored=True,
        before=old,after=counts(),reviewed=[34,106],rejected=[102,105,107],
        noCapture=[80,81,92,103,104],disabled=106,otherSource=34,windowTitle=101)
    (out/('blank-'+suffix+'.json')).write_text(json.dumps(result,indent=2),'utf8')
    print('PASS no synthetic writes, service and preferences restored')
