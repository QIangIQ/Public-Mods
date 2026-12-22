"""Joins every mod that is split into parts (.zip.001 ...) into one normal zip and puts it on a GitHub Release.
Release 'large-mods': one zip per split mod. Release 'lacrima': one zip per colour (mesh + textures; Base also has the code).
Runs in .github/workflows/release-zips.yml after every change to a split mod. Unchanged files are not uploaded again."""
import glob, hashlib, io, json, os, subprocess, sys, zipfile

REPO = os.environ['GITHUB_REPOSITORY']
OUT = os.environ.get('OUT', 'release_out')
os.makedirs(OUT, exist_ok=True)


def gh(*a, ok=True):
    r = subprocess.run(['gh', *a], capture_output=True, text=True)
    if ok and r.returncode:
        sys.exit('gh %s: %s' % (' '.join(a[:3]), r.stderr))
    return r.stdout if r.returncode == 0 else None


def read(p):
    with open(p, 'rb') as f:
        return f.read()


def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def publish(tag, title, notes, files):
    note = os.path.join(OUT, tag + '.md')
    with open(note, 'w', encoding='utf-8') as f:
        f.write(notes)
    if gh('release', 'view', tag, '-R', REPO, ok=False) is None:
        gh('release', 'create', tag, '-R', REPO, '--target', 'main', '--title', title, '--notes-file', note)
    else:
        gh('release', 'edit', tag, '-R', REPO, '--title', title, '--notes-file', note)
    api = 'repos/%s/releases/tags/%s' % (REPO, tag)
    have = {a['name']: a.get('digest') for a in json.loads(gh('api', api))['assets'] if a['state'] == 'uploaded'}
    for p in files:
        n, want = os.path.basename(p), 'sha256:' + sha(p)
        if have.get(n) == want:
            print(tag, n, 'unchanged')
            continue
        gh('release', 'upload', tag, p, '-R', REPO, '--clobber')
        print(tag, n, os.path.getsize(p), 'uploaded', flush=True)
    now = {a['name']: a.get('digest') for a in json.loads(gh('api', api))['assets']}
    for p in files:
        if now.get(os.path.basename(p)) != 'sha256:' + sha(p):
            sys.exit('%s on the release is not the file that was built' % os.path.basename(p))


# every split mod except Lacrima: the parts put back together
split = {}
for f in glob.glob('**/*.zip.[0-9][0-9][0-9]', recursive=True):
    f = f.replace(os.sep, '/')
    if 'Lacrima' not in f:
        split.setdefault(f[:-4], []).append(f)
large = []
for z, parts in sorted(split.items()):
    o = os.path.join(OUT, os.path.basename(z))
    with open(o, 'wb') as w:
        for p in sorted(parts):
            w.write(read(p))
    if zipfile.ZipFile(o).testzip():
        sys.exit('damaged: ' + z)
    print(z, len(parts), 'parts', os.path.getsize(o), flush=True)
    large.append(o)
publish('large-mods', 'Large mods as one zip each',
        'The mods that are split into parts in the repo, each as one normal zip. Extract into `Warhammer 40,000 DARKTIDE\\mods` and follow the README of the mod:\n\n'
        + '\n'.join('- `%s`: [README](https://github.com/%s/blob/main/%s/README.md)' % (os.path.basename(z), REPO, os.path.dirname(z)) for z in sorted(split))
        + '\n\nSister Lacrima has her own release: [one zip per colour](https://github.com/%s/releases/tag/lacrima).\n' % REPO, large)

# Lacrima: lacrima/files.txt lists what belongs to each colour (the installer uses the same list)
sets = {}
for line in read('lacrima/files.txt').decode().splitlines():
    q = line.split()
    if len(q) == 4 and q[1] in ('zip', 'part'):
        if sha(q[3]) != q[2]:
            sys.exit('lacrima/files.txt is out of date for %s: the installer would refuse it. Regenerate the list.' % q[3])
        sets.setdefault(q[0], []).append(q)
colours = []
for s, rows in sets.items():
    src = [zipfile.ZipFile(q[3]) for q in rows if q[1] == 'zip'] + [zipfile.ZipFile(io.BytesIO(b''.join(read(q[3]) for q in rows if q[1] == 'part')))]
    o = os.path.join(OUT, 'Lacrima_%s_full.zip' % s)
    seen = {}
    with zipfile.ZipFile(o, 'w') as w:
        for z in src:
            for n in z.namelist():
                if n.endswith('/'):
                    continue
                d = z.read(n)
                h = hashlib.sha256(d).digest()
                if n in seen:
                    if seen[n] != h:
                        sys.exit('%s is in two zips with different contents' % n)
                    continue
                seen[n] = h
                w.writestr(zipfile.ZipInfo(n, date_time=(2026, 1, 1, 0, 0, 0)), d, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    if zipfile.ZipFile(o).testzip():
        sys.exit('damaged: ' + o)
    print(o, len(seen), 'files', os.path.getsize(o), flush=True)
    colours.append(o)
publish('lacrima', 'Sister Lacrima: one zip per colour', '''Sister Lacrima as normal zips. No parts to join; Windows' own "Extract All" works.

1. Close the game. Extract `Lacrima_Base_full.zip` into `Warhammer 40,000 DARKTIDE\\mods`, so you get `mods\\QIangIQsNovitiate`.
2. If you want another colour too, extract that zip into the same `mods` folder and let it merge.
3. Add `QIangIQsNovitiate` to `mods\\mod_load_order.txt`, below `CustomAssets`, and start the game. Help: [lacrima/README.md](https://github.com/%s/blob/main/lacrima/README.md).
''' % REPO, colours)
print('done')
