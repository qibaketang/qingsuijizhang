"""Only operates on the dedicated emulator, using synthetic receipts."""
from emulator_checks import app,verify_device,command,shell,state,out,snapshot
import time,json,sys,re
verify_device()
assert 'DEBUGGABLE' in shell('dumpsys','package',app)
assert state()['auto']['wxOcr'] and state()['auto']['aliOcr']
wx,ali=app+'.wxtest',app+'.test'
def mark(title):
    return title in shell('dumpsys','window','windows')
def await_window(title,expected=True,seconds=9):
    until=time.monotonic()+seconds
    while time.monotonic()<until:
        if mark(title)==expected:return
        time.sleep(.11)
    snapshot('115-fail')
    raise AssertionError(title+' expected '+str(expected))
def open_fixture(n,source=wx):
    t=time.monotonic()
    output=shell('am','start','-S','-W','-n',source+'/'+app+'.MMWebViewUI','--ei','case',n)
    assert 'Error' not in output,output[:160]
    return t
def compare(n,pkg,quick):
    base=state()
    started=open_fixture(n,pkg)
    first=None
    if quick:
        await_window('识别此账单')
        first=round(time.monotonic()-started,2)
        time.sleep(.22)
        snapshot('115-action'+str(n))
        assert not mark('核对账单')
        assert len(state()['inbox'])==len(base['inbox'])
        shell('input','tap',655,1070)
    await_window('核对账单')
    total=round(time.monotonic()-started,2)
    time.sleep(.95)
    snapshot('115-review-'+pkg.split('.')[-1]+str(n))
    assert len(state()['inbox'])==len(base['inbox'])
    assert len(state()['records'])==len(base['records'])
    shell('input','keyevent','KEYCODE_BACK')
    await_window('核对账单',False)
    time.sleep(.6)
    assert not mark('识别此账单')
    assert len(state()['inbox'])==len(base['inbox'])
    line={'fixture':n,'pkg':pkg,'actionFromLaunch':first,'windowFromLaunch':total,'cancelNoWrite':True}
    print(line,flush=True)
    return line
if __name__=='__main__':
    lines=[]
    for n,pkg,quick in [(34,wx,True),(35,wx,True),(34,ali,True),(36,wx,False),(37,ali,False),(38,wx,False),(39,wx,False),(40,ali,False),(41,ali,False),(27,wx,False),(21,wx,False)]:
        lines.append(compare(n,pkg,quick))
        (out/'quick-review-avd.json').write_text(json.dumps(lines,ensure_ascii=False,indent=2),encoding='utf8')
    for n in [26,42]:
        open_fixture(n)
        time.sleep(3)
        assert not mark('核对账单') and not mark('识别此账单')
    print('PASS ignored password and pending screens')
