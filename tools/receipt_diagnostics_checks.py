"""Check opt-in, cancellation, persistence and deletion only on the Qingsui36 lab."""
from receipt_context_checks import *
from xml.etree import ElementTree

def history():
    verify_device()
    path='shared_prefs/receipt_diagnostics.xml'
    if 'receipt_diagnostics.xml' not in command('exec-out','run-as',lab,'ls','shared_prefs'):return {}
    raw=command('exec-out','run-as',lab,'cat',path)
    text=ElementTree.fromstring(raw).findtext("string[@name='recent']")
    return json.loads(text) if text else {}

def settings():
    assert enabled() in ('','null')
    home()
    shell('am','force-stop',lab)
    host()
    tap('我的')
    tap('自动记账',True)
    shell('input','swipe',345,1430,345,370,420)
    time.sleep(.55)
    tap('识别诊断',True)

def audit(data):
    assert set(data)=={'started','total','rows'} and 0<len(data['rows'])<=40
    steps=[]
    for row in data['rows']:
        assert set(row)=={'at','source','entry','id','flow','nodes','fields'}
        assert row['source'] in ('WX','ALI','LOCAL','OTHER')
        assert 1<=len(row['flow'])<=20
        assert all(isinstance(ms,int) and 0<=ms<=600000 for _,ms in row['flow'])
        steps.append([code for code,_ in row['flow']])
        for code,ms in row['flow']:
            if code=='READY':print('Event to ready (ms)',ms,flush=True)
    print('Diagnostic steps',steps,flush=True)
    return steps

if __name__=='__main__':
    verify_device()
    old=counts()
    deploy()
    settings()
    if history():
        tap('清空诊断')
        tap('确认清空')
    tap('开始诊断')
    tap('开始记录')
    find('停止记录')
    snapshot('a1-running')
    home()
    try:
        with connected():
            quiet(108)
            preview(109)
            time.sleep(.7)
            steps=audit(history())
            assert any(flow[-4:]==['SHOW','READY','CLOSE_REQUEST','CANCELLED'] for flow in steps)
    finally:
        time.sleep(.9)
        if history():
            audit(history())
    settings()
    find('诊断已停止')
    snapshot('a1-stopped')
    assert history()['rows']
    tap('清空诊断')
    tap('确认清空')
    find('开始诊断')
    time.sleep(.7)
    assert not history()
    home()
    with connected():
        quiet(108)
        preview(109)
    time.sleep(.8)
    assert not history() and counts()==old and enabled() in ('','null')
    print('PASS same outcomes on/off, clean after restart and clear, no synthetic writes')
    if sys.argv[1:]==['--payments']:
        # Uses the same two disposable fixture records as receipt_context_checks.save.
        assert prices()==past and read()['auto']['direct']
        settings()
        tap('开始诊断')
        tap('开始记录')
        find('停止记录')
        home()
        try:
            save()
        finally:
            time.sleep(1)
            data=history()
            steps=audit(data)
        assert any('BOOKED' in flow for flow in steps)
        assert any('SAVE_REQUEST' in flow and 'SAVED' in flow for flow in steps)
        assert any('KNOWN' in flow or 'DUPLICATE' in flow for flow in steps)
        for marker in ['星河茶室','柳溪手作','47.21','203.00','TESTLIVE','MYORDER','cn.qingsui']:
            assert marker not in json.dumps(data,ensure_ascii=False)
        settings()
        tap('清空诊断')
        tap('确认清空')
        time.sleep(.7)
        home()
        assert not history()
        print('PASS automatic payment, manual save, deduplication and no fixture text in diagnostics')
