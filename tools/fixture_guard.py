"""Strict boundaries for disposable test APK transitions on the project AVD."""
from emulator_checks import verify_device,app,shell,state,command,base

def remove_debug_fixture():
    verify_device()
    assert 'DEBUGGABLE' in shell('dumpsys','package',app)
    assert shell('pm','path',app+'.test') and shell('pm','path',app+'.wxtest')
    d=state()
    assert len(d['books'])==1 and d['books'][0]['id']=='daily'
    assert d['settings']['name']=='记账人' and not d['settings']['avatar']
    for name in ['accounts','debts','plans','holdings','wishes','tags','rules','fixes']:
        assert not d[name]
    known={1680,2540,520,1380,3670,4280,888,1250,2980,2135,5500,8098,2761,3250,4020,2843,975,7930,100,1782,1870}
    assert d['records'] and len(d['records'])<=20
    assert {r['cents'] for r in d['records']} >= {1680,2540,520,2980,1380,3670,4280,1250,888}
    for r in d['records']+d['inbox']:
        assert not r['photos']
        if r['cents']==3650:
            assert r.get('app') in ('','wx','ali') and r['source']=='截图' and r['merchant'] in ('青穗咖啡店','青德咖啡店')
        else:
            assert r['cents'] in known and r.get('app') in ['ali','wx']
        if r['cents']==1782:assert r['app']=='wx' and not r['merchant']
        if r['cents']==1870:assert r['merchant']=='林记早餐店' and r['date']=='2026-11-12'
    assert all(r['autoId'] and any(i['id']==r['autoId'] for i in d['inbox']) for r in d['records'])
    assert 'Success' in command('uninstall',app)
    print('Removed only the verified synthetic debug fixture from Qingsui36.',flush=True)
