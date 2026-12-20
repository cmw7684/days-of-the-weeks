#!/usr/bin/env python3
"""Stitch pending podcast episodes into single MP3s.

Each podcast/pending/YYYY-MM-DD.json lists the episode's audio clips in order
(short-lived links from the voice service). This downloads them, adds a short
chime at each end and a natural pause between speakers, normalises loudness,
writes podcast/episodes/YYYY-MM-DD.mp3 and updates podcast/episodes.json.
Runs in GitHub Actions (see .github/workflows/deploy.yml).
"""
import json, pathlib, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PENDING = ROOT / 'podcast' / 'pending'
EPISODES = ROOT / 'podcast' / 'episodes'
INDEX = ROOT / 'podcast' / 'episodes.json'


def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def fetch(url, dest):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as r, open(dest, 'wb') as f:
                f.write(r.read())
            return
        except Exception as e:  # retry flaky downloads
            if attempt == 3:
                raise RuntimeError(f'download failed: {e}')
            time.sleep(3 * (attempt + 1))


def build(job):
    date = job['date']
    out = EPISODES / f'{date}.mp3'
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        wavs = []
        # chime: two soft notes
        chime = tmp / 'chime.wav'
        run('ffmpeg', '-y', '-f', 'lavfi', '-i', 'sine=frequency=659:duration=0.35', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=0.6',
            '-filter_complex', '[0]afade=t=out:st=0.2:d=0.15,volume=0.25[a];[1]adelay=250,afade=t=out:st=0.6:d=0.25,volume=0.25[b];[a][b]amix=inputs=2:duration=longest,apad=pad_dur=0.6',
            '-ar', '44100', '-ac', '1', str(chime))
        gap = tmp / 'gap.wav'
        run('ffmpeg', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.45', str(gap))
        wavs.append(chime)
        for i, url in enumerate(job['segments']):
            mp3 = tmp / f'{i:03d}.mp3'
            fetch(url, mp3)
            wav = tmp / f'{i:03d}.wav'
            run('ffmpeg', '-y', '-i', str(mp3), '-ar', '44100', '-ac', '1', str(wav))
            if i:
                wavs.append(gap)
            wavs.append(wav)
        wavs.append(chime)
        lst = tmp / 'list.txt'
        lst.write_text(''.join(f"file '{w}'\n" for w in wavs))
        joined = tmp / 'joined.wav'
        run('ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(joined))
        EPISODES.mkdir(parents=True, exist_ok=True)
        run('ffmpeg', '-y', '-i', str(joined), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '1', '-b:a', '64k',
            '-metadata', f"title={job.get('title', 'The Weekly Weeks')}", '-metadata', 'artist=The Weekly Weeks', str(out))
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(out)],
                               capture_output=True, text=True, check=True).stdout.strip())
    return {'date': date, 'title': job.get('title', ''), 'summary': job.get('summary', ''), 'hosts': job.get('hosts', ''),
            'file': f'podcast/episodes/{date}.mp3', 'duration': round(dur)}


def main():
    index = json.loads(INDEX.read_text()) if INDEX.exists() else {'episodes': []}
    done = 0
    for p in sorted(PENDING.glob('*.json')):
        job = json.loads(p.read_text())
        print('building', job['date'], len(job['segments']), 'clips', flush=True)
        try:
            ep = build(job)
        except Exception as e:
            print('FAILED', job['date'], e, file=sys.stderr)
            continue
        index['episodes'] = [e for e in index['episodes'] if e['date'] != ep['date']] + [ep]
        index['episodes'].sort(key=lambda e: e['date'], reverse=True)
        p.unlink()
        done += 1
        print('built', ep, flush=True)
    INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False) + '\n')
    print(done, 'episode(s) built')


if __name__ == '__main__':
    main()
