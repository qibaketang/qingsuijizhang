from emulator_checks import *
verify_device()
before=state()
assert before['auto']['enabled']
tap('自动记账支持的应用',True)
tap('支付宝')
assert 'ali' not in state()['auto']['apps']
fixture(8,3)
assert state()['records']==before['records']
print('Channel disabled: transaction ignored',flush=True)
start()
tap('支付宝')
assert 'ali' in state()['auto']['apps']
shell('input','keyevent','KEYCODE_BACK')
time.sleep(.6)
tap('已识别的账单',True)
snapshot('recognized')
print('Per-app control verified',flush=True)
