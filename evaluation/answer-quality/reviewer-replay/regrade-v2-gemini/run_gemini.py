"""(Copied from the 655 browser pilot grading, paths changed for the blind Gemini re-grade of the 178 replay replies.) Runs the blind scoring packets through the owner's local Gemini (agy, Google's Antigravity CLI, signed in with his
Google account; never an API key), one call at a time, the way askrigor-run calls it (R70): an empty folder, agy's
sandbox, slash commands off, R70's settings for this session only (deny every file, command, page and tool server),
the environment of gemini_env (HOME, USER, LOGNAME, LANG, TERM, PATH only), stdin closed, its own log kept beside the
outputs, and agy must list no MCP server and no plugin. Each call is used only when agy's log shows exactly one model
reply request and no other model request (a web search or other tool adds requests), and the empty folder stays empty.

usage: python3 -I run_gemini.py [CASE-or-packet-file ...]   (default: every packet in packets/manifest.json, in order;
a packet whose output was already accepted is skipped)
"""
import datetime, json, os, re, signal, subprocess, sys, time

G = '<work>/regrade-655-gemini'
AGY = os.path.expanduser('~/.local/bin/agy')
MODEL = 'gemini-4-neon-high'   # askrigor-runner-deep/deep/roles.py GEMINI_MODEL
SECONDS, GRACE = 900, 20
CWD = os.path.join(G, 'cwd')
SETTINGS = os.path.join(G, 'prompts', 'gemini-settings.json')
# askrigor-run GEMINI_SETTINGS, copied exactly
GEMINI_SETTINGS = {"allowNonWorkspaceAccess": False,
                   "permissions": {"deny": ["read_file(/)", "write_file(/)", "command(*)", "read_url(*)",
                                            "execute_url(*)", "mcp(*)"]}}
REPLIES = re.compile(r':streamGenerateContent\b')   # askrigor-run GEMINI_REPLIES
OTHER = re.compile(r':generateContent\b')            # askrigor-run GEMINI_SEARCHES (a web search's own request)
STOP_WORDS = re.compile(r'not eligible|ineligible|not logged in|not authenticated|sign in|quota|rate[ -]?limit|'
                        r'resource[_ ]exhausted|too many requests|\b429\b', re.I)


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def gemini_env():
    """askrigor-run gemini_env, copied: HOME (agy's own sign-in) and the plain basics, nothing else."""
    user = os.environ.get('USER') or os.environ.get('LOGNAME') or ''
    return {'HOME': os.path.expanduser('~'), 'USER': user, 'LOGNAME': user, 'LANG': 'C.UTF-8', 'TERM': 'dumb',
            'PATH': ':'.join([os.path.dirname(AGY), '/usr/local/bin', '/usr/bin', '/bin'])}


def lists_nothing():
    """askrigor-run agy_lists_nothing: agy must list no MCP server and no plugin."""
    for words, empty in ((['mcp', 'list'], 'no mcp servers configured'), (['plugin', 'list'], 'no plugins installed')):
        r = subprocess.run([AGY, *words], cwd=CWD, stdin=subprocess.DEVNULL, capture_output=True, text=True,
                           env=gemini_env(), timeout=30)
        seen = f'{r.stdout}\n{r.stderr}'
        if r.returncode != 0 or empty not in seen.lower():
            return f"agy {' '.join(words)}: exit {r.returncode}: {seen.strip()[:300]}"
    return None


def run(packet):
    case = packet['case']
    stem = packet['file'].replace('.prompt.txt', '')
    prompt = open(os.path.join(G, 'prompts', packet['file']), encoding='utf-8').read()
    log = os.path.join(G, 'raw', f'{stem}.agy.log')
    if os.path.exists(log):
        os.rename(log, log + f'.before-{int(time.time())}')
    args = [AGY, '-p', prompt, '--model', MODEL, '--output-format', 'text', '--print-timeout', f'{SECONDS}s',
            '--sandbox', '--disable-slash-commands', '--settings', SETTINGS, '--log-file', log]
    rec = dict(case=case, packet=packet['file'], packet_sha256=packet['sha256'], prompt_bytes=len(prompt.encode()),
               model=MODEL, args=['agy', '-p', '<packet>'] + args[3:], started_utc=now())
    began = time.monotonic()
    child = subprocess.Popen(args, cwd=CWD, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             env=gemini_env(), start_new_session=True)
    late = False
    try:
        out, err = child.communicate(timeout=SECONDS + GRACE)
    except subprocess.TimeoutExpired:
        late = True
        os.killpg(child.pid, signal.SIGKILL)
        out, err = child.communicate()
    rec.update(ended_utc=now(), seconds=round(time.monotonic() - began, 1), exit=child.returncode, late=late)
    out, err = out.decode('utf-8', 'replace'), err.decode('utf-8', 'replace')
    open(os.path.join(G, 'raw', f'{stem}.out.txt'), 'w', encoding='utf-8').write(out)
    open(os.path.join(G, 'raw', f'{stem}.err.txt'), 'w', encoding='utf-8').write(err)
    replies = other = 0
    neon = auth_try = auth_ok = False
    try:
        for line in open(log, encoding='utf-8', errors='replace'):
            replies += len(REPLIES.findall(line))
            other += len(OTHER.findall(line))
            neon = neon or 'Neon' in line
            auth_try = auth_try or 'trying silent auth' in line
            auth_ok = auth_ok or 'silent auth succeeded' in line
    except OSError:
        pass
    leftover = os.listdir(CWD)
    rec.update(log_reply_requests=replies, log_other_requests=other, log_names_neon=neon,
               log_auth_tried=auth_try, log_auth_ok=auth_ok, cwd_after=leftover, out_bytes=len(out.encode()))
    problems = []
    if late:
        problems.append('passed its time limit')
    if child.returncode != 0:
        problems.append(f'exit {child.returncode}')
    if replies != 1 or other != 0:
        problems.append(f'log shows {replies} reply requests and {other} other requests (a tool may have run)')
    if leftover:
        problems.append(f'the empty folder now holds {leftover}')
    if not out.strip():
        problems.append('empty output')
    failed = child.returncode != 0 or not out.strip()
    if failed and STOP_WORDS.search(err + '\n' + out):
        problems.append('stop words in agy output: ' + STOP_WORDS.search(err + '\n' + out).group(0))
    rec['problems'] = problems
    json.dump(rec, open(os.path.join(G, 'raw', f'{stem}.run.json'), 'w', encoding='utf-8'), indent=1)
    return rec


def main():
    manifest = {'packets': json.load(open(os.path.join(G, 'prompts', 'manifest.json'), encoding='utf-8'))}
    wanted = set(sys.argv[1:])
    packets = [p for p in manifest['packets'] if not wanted or p['case'] in wanted or p['file'] in wanted]
    if os.listdir(CWD):
        sys.exit(f'{CWD} is not empty')
    json.dump(GEMINI_SETTINGS, open(SETTINGS, 'w', encoding='utf-8'))
    why = lists_nothing()
    if why:
        sys.exit(f'stopped before any call: {why}')
    for p in packets:
        stem = p['file'].replace('.prompt.txt', '')
        done = os.path.join(G, 'raw', f'{stem}.run.json')
        if os.path.exists(done) and not json.load(open(done, encoding='utf-8')).get('problems'):
            print(stem, 'already accepted; skipped', flush=True)
            continue
        print(now(), stem, 'start', f"{p['bytes']:,} bytes", flush=True)
        rec = run(p)
        print(now(), stem, 'done', rec['seconds'], 's', 'exit', rec['exit'], 'requests', rec['log_reply_requests'],
              rec['log_other_requests'], 'neon', rec['log_names_neon'], 'problems', rec['problems'], flush=True)
        if any(x.startswith('stop words') for x in rec['problems']):
            sys.exit('stopped: agy reported a sign-in, eligibility or limit problem; see raw/' + stem + '.err.txt')


if __name__ == '__main__':
    main()
