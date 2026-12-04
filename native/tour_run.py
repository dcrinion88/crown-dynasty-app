#!/usr/bin/env python3
"""The build machine's part of the screen tour (see tour.js). Run from native/ on one of GitHub's Macs:
     python3 tour_run.py <folder for the pictures> <path to the built App.app> [part of a device's name]
It starts an iPad in Apple's simulator, puts the app on it and opens it. The tour inside the app writes a line to
Library/tour/step.txt at every screen; this script takes a picture of the simulator's screen, answers in ack.txt, and
turns the simulator when the tour asks. Pictures, the tour's own record and the app's log are left in the folder."""
import json, os, re, shutil, subprocess, sys, time

BID = 'com.lanternfall.swordandsuccession'
OUT = os.path.abspath(sys.argv[1]); APP = sys.argv[2]; WANT = sys.argv[3] if len(sys.argv) > 3 else ''
WANT, _, MAJOR = WANT.partition('@')   # "iPad Air 11-inch (M3)@18" asks for that iPad with iOS 18; "@18" alone for the largest iPad with iOS 18
os.makedirs(OUT, exist_ok=True)

def sh(*a, timeout=300):
    try: r = subprocess.run(a, capture_output=True, text=True, timeout=timeout); return r.returncode, (r.stdout or '').strip(), (r.stderr or '').strip()
    except subprocess.TimeoutExpired: return 124, '', 'timed out after %ds' % timeout
def must(*a, timeout=300):
    c, o, e = sh(*a, timeout=timeout)
    if c: print('::error::' + ' '.join(a[:4]) + ' failed: ' + (e or o)[-600:]); finish(1)
    return o
def ver(runtime): m = re.search(r'iOS-(\d+)-(\d+)', runtime); return (int(m.group(1)), int(m.group(2))) if m else (0, 0)

steps = []; udid = None
def finish(code):
    json.dump(steps, open(os.path.join(OUT, 'steps.json'), 'w'), indent=1)
    if udid:
        c, o, e = sh('xcrun', 'simctl', 'spawn', udid, 'log', 'show', '--last', '8m', '--style', 'compact', '--predicate', 'process == "App"', timeout=120)
        lines = [l for l in o.splitlines() if re.search(r'tour|error|fault|⚡️', l, re.I)]
        open(os.path.join(OUT, 'app-log.txt'), 'w').write('\n'.join(lines[-600:]))
        print('the app\'s log, last lines:'); print('\n'.join(l[:300] for l in lines[-25:]))
        if os.path.isdir(os.path.join(OUT, 'small')): shutil.copy(os.path.join(OUT, 'app-log.txt'), os.path.join(OUT, 'small'))
        # leave nothing running: a simulator left open keeps the job from closing
        sh('xcrun', 'simctl', 'shutdown', udid, timeout=120); sh('killall', 'Simulator', timeout=30)
    sys.exit(code)

# ---- pick an iPad
devs = json.loads(must('xcrun', 'simctl', 'list', 'devices', 'available', '-j'))['devices']
ipads = [(ver(rt), d['name'], d['udid']) for rt, ds in devs.items() if 'iOS' in rt for d in ds if 'iPad' in d['name']]
if MAJOR.strip().isdigit() and any(x[0][0] == int(MAJOR) for x in ipads): ipads = [x for x in ipads if x[0][0] == int(MAJOR)]
print('iPads on this machine:'); [print('  iOS %d.%d  %s' % (v[0], v[1], n)) for v, n, u in sorted(ipads)]
for want in [WANT, 'iPad Pro 13-inch', 'iPad Pro (12.9-inch)', 'iPad Air 13-inch', 'iPad Pro 11-inch', 'iPad']:
    hit = sorted(x for x in ipads if want and want.lower() in x[1].lower())
    if hit: v, name, udid = hit[-1]; break
if not udid:   # none ready-made: make one from the newest iOS and the largest iPad the machine knows
    rts = [r for r in json.loads(must('xcrun', 'simctl', 'list', 'runtimes', '-j'))['runtimes'] if r.get('isAvailable') and r.get('platform', 'iOS') == 'iOS']
    types = [t for t in json.loads(must('xcrun', 'simctl', 'list', 'devicetypes', '-j'))['devicetypes'] if 'iPad' in t['name']]
    if not rts or not types: print('::error::this machine has no iOS simulator to make an iPad from'); finish(1)
    rt = sorted(rts, key=lambda r: ver(r['identifier']))[-1]; t = ([x for x in types if 'Pro 13' in x['name']] or [x for x in types if 'Pro' in x['name']] or types)[-1]
    name = t['name']; v = ver(rt['identifier']); udid = must('xcrun', 'simctl', 'create', 'tour ' + name, t['identifier'], rt['identifier'])
print('chosen: %s, iOS %d.%d (%s)' % (name, v[0], v[1], udid))
open(os.path.join(OUT, 'device.txt'), 'w').write('%s, iOS %d.%d\n' % (name, v[0], v[1]))

# ---- start it, put the app on it, open the app
sh('xcrun', 'simctl', 'boot', udid, timeout=300)
print('waiting for the iPad to start...'); c, o, e = sh('xcrun', 'simctl', 'bootstatus', udid, '-b', timeout=900)
if c: print('::error::the simulator did not start: ' + (e or o)[-400:]); finish(1)
sh('open', '-a', 'Simulator', '--args', '-CurrentDeviceUDID', udid); time.sleep(20)
must('xcrun', 'simctl', 'install', udid, APP, timeout=300)
print('launch: ' + must('xcrun', 'simctl', 'launch', udid, BID, timeout=120))
data = must('xcrun', 'simctl', 'get_app_container', udid, BID, 'data'); tour = os.path.join(data, 'Library', 'tour')

def shot(fname):
    for go in (1, 2):
        t = time.time(); c, o, e = sh('xcrun', 'simctl', 'io', udid, 'screenshot', '--type=png', os.path.join(OUT, fname), timeout=150)
        if not c: print('  picture in %.0f s' % (time.time() - t)); return
        print('  picture failed (try %d): %s' % (go, (e or o)[-200:]))
def turn():
    script = ['tell application "Simulator" to activate', 'delay 1.5',
              'tell application "System Events" to tell process "Simulator" to click menu item "Rotate Left" of menu "Device" of menu bar item "Device" of menu bar 1']
    c, o, e = sh('osascript', *sum((['-e', s] for s in script), []), timeout=60); print('  turn by the menu: code %d %s %s' % (c, o[-200:], e[-300:]))
    if c:
        c, o, e = sh('osascript', '-e', 'tell application "Simulator" to activate', '-e', 'delay 1', '-e', 'tell application "System Events" to key code 123 using command down', timeout=60)
        print('  turn by the keyboard: code %d %s %s' % (c, o[-200:], e[-300:]))
    time.sleep(3); sh('screencapture', '-x', os.path.join(OUT, 'mac-after-turn.png'), timeout=30)

# ---- follow the tour
seen = 0; t0 = time.time(); last = time.time(); code = 0
while True:
    time.sleep(0.4); now = time.time()
    if now - t0 > 3300: print('::error::the tour did not finish in 55 minutes'); code = 1; break
    if now - last > 420: print('::error::the tour stopped answering after step %d' % seen); shot('stuck-after-%02d.png' % seen); code = 1; break
    try: s = json.load(open(os.path.join(tour, 'step.txt')))
    except Exception: continue
    if s.get('n') == seen: continue
    seen = s['n']; last = now; steps.append(s)
    print('%02d  %s  %s  %dx%d%s%s' % (s['n'], 'upright ' if s['pass'] == 1 else 'sideways', s['name'], s['w'], s['h'],
          ('  STICKS OUT: ' + json.dumps(s['out'])) if s.get('out') else '', ('  notes: ' + json.dumps(s['notes'])) if s.get('notes') else ''), flush=True)
    if s['name'] == 'end': break
    if s['name'] == 'turn': turn(); shot('%02d-turn.png' % s['n'])
    elif s['name'] != 'done':
        # twice, a few seconds apart, keeping the second: the first asks the simulator for a fresh frame, the second gets it
        f = '%02d-%s.png' % (s['n'], re.sub(r'[^a-z0-9]+', '-', s['name'].lower()).strip('-')); time.sleep(2); shot(f); time.sleep(3); shot(f)
    open(os.path.join(tour, 'ack.txt'), 'w').write(str(s['n']))
if os.path.exists(os.path.join(tour, 'log.json')): shutil.copy(os.path.join(tour, 'log.json'), os.path.join(OUT, 'tour-log.json'))

# ---- small copies, for looking at quickly
small = os.path.join(OUT, 'small'); os.makedirs(small, exist_ok=True)
for f in sorted(os.listdir(OUT)):
    if f.endswith('.png'): sh('sips', '-Z', '1500', '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', os.path.join(OUT, f), '--out', os.path.join(small, f[:-4] + '.jpg'), timeout=60)
for f in ['device.txt']: shutil.copy(os.path.join(OUT, f), small)
json.dump(steps, open(os.path.join(small, 'steps.json'), 'w'), indent=1)
names = [s['name'] for s in steps]; sideways = [s for s in steps if s['pass'] == 2 and s['name'] not in ('turn', 'done', 'end')]
print('\n%d steps; finished: %s; sideways screens that were really wide: %d of %d' % (len(steps), 'end' in names, sum(1 for s in sideways if s['w'] > s['h']), len(sideways)))
bad = [s for s in steps if s.get('out')]
print('screens where something sticks out: %d' % len(bad)); [print('  %02d %s: %s' % (s['n'], s['name'], json.dumps(s['out']))) for s in bad]
finish(code)
