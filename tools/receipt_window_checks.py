"""Time the lightweight confirm window and guard a continuously refreshed result on Qingsui36."""
from receipt_sequence_checks import *
verify_device()
def refresh_lab():
    assert shell('settings','get','secure','enabled_accessibility_services') in ('null','',access)
    assert 'Success' in command('install','-r','-t',apk,timeout=90)
    assert 'DEBUGGABLE' in shell('dumpsys','package',lab)
    host()
    assert [i['cents'] for i in read()['records']]==[3708,4280,1380]
    assert read()['auto']['wxOcr'] and read()['auto']['aliOcr']
    shell('cmd','notification','allow_listener',notifier)
    shell('settings','put','secure','enabled_accessibility_services',access)
    shell('settings','put','secure','accessibility_enabled','1')
    time.sleep(1)
    home()
    time.sleep(.7)
def timings():
    pid=shell('pidof',lab)
    assert pid.isdigit()
    def ready():
        return shell('logcat','-d','-v','raw','--pid',pid,'-s','QingsuiCheck:I').splitlines().count('review_ready')
    checks=[]
    for n,pkg in [(38,wx),(41,ali),(39,wx),(34,wx),(34,ali),(37,ali),(40,ali),(27,wx),(21,wx)]:
        # Start on Home so force-stopping the next fixture cannot uncover a
        # previously cancelled receipt underneath the one being timed.
        home()
        time.sleep(.5)
        assert not has()
        before=ready()
        start=time.monotonic()
        fixture(n,pkg,'MMWebViewUI')
        action=None
        if n==34:
            while not has('识别此账单'):
                assert time.monotonic()-start<8
                time.sleep(.09)
            assert not has() and counts()==(3,3)
            time.sleep(.18)
            action=round(time.monotonic()-start,2)
            assert ready()==before
            start=time.monotonic()
            shell('input','tap',655,1070)
        while ready()<=before or not has():
            if time.monotonic()-start>10:
                snapshot('light-fail')
                raise AssertionError('window failed to report ready '+str(n))
            time.sleep(.06)
        secs=round(time.monotonic()-start,2)
        assert has()
        time.sleep(.34)
        snapshot('light-'+str(n)+'-'+pkg.split('.')[-1])
        assert counts()==(3,3)
        close()
        time.sleep(1.5)
        assert counts()==(3,3) and not has() and ready()==before+1, ('unexpected repeat',n)
        checks.append(dict(case=n,pkg=pkg,seconds=secs,action=action))
        print('ready',checks[-1],flush=True)
    # The receipt already saved by the previous run must not reappear.
    home()
    fixture(54)
    tap('查看交易明细')
    window()
    snapshot('light-first')
    close()
    tap('返回全部账单')
    tap('查看转账凭证')
    time.sleep(2)
    assert not has() and counts()==(3,3)
    # Exercise the full write bridge from the new, smaller WebView entry.
    fixture(30,wx)
    window()
    snapshot('light-confirm')
    close(True)
    wait_count(4)
    row=read()['records'][-1]
    assert row['cents']==4020 and row['merchant']=='小满便利店'
    assert read()['inbox'][-1]['record']==row['id']
    (out/'window-report.json').write_text(json.dumps(dict(version='1.1.6',sha256=hashlib.sha256(apk.read_bytes()).hexdigest(),
        previews=checks,noRepeat=True,saved=4020),indent=2),'utf8')
    print('PASS lightweight window field transfer, real commit, same-order suppression',flush=True)
def churn():
    wait_count(4)
    fixture(18,wx)
    wait_count(5)
    assert read()['records'][-1]['cents']==888
    started=time.monotonic()
    report=[]
    for second in [0,20,50,95,157,185]:
        time.sleep(max(0,second-(time.monotonic()-started)))
        assert wx in shell('dumpsys','activity','activities').split('mResumedActivity:')[-1] or wx in shell('dumpsys','window','windows')
        record,inbox=counts()
        assert (record,inbox)==(5,5) and not has() and not has('识别此账单')
        assert sum(1 for i in read()['records'] if i['cents']==888)==1
        report.append([second,record,inbox,False])
        (out/'refresh-116.json').write_text(json.dumps(report),'utf8')
        print('one new receipt after',second,'seconds',flush=True)
    home()
if __name__=='__main__':
    step=sys.argv[1] if len(sys.argv)>1 else 'all'
    if step in ('all','timings'):refresh_lab()
    if step in ('all','timings','again'):timings()
    if step in ('all','churn'):churn()
    if step=='all':disconnect()
