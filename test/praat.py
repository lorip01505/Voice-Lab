"""Calcola con Praat (via Parselmouth) i valori di riferimento per i file di prova.

Per l'AVQI segue la procedura pubblicata da Barsties e Maryn (2016, versione 03.01).
Uso: python riferimento_praat.py cartella_wav uscita.json
"""

import json
import math
import sys
from pathlib import Path

import parselmouth
from parselmouth.praat import call


def number_after(report, label):
    line = next(row for row in report.splitlines() if label in row)
    text = line.split(label)[1].strip().split()[0].rstrip("%")
    return math.nan if text.startswith("--") else float(text)


def zero_crossing_rate(part):
    period = call(part, "Get sampling period")
    start_zero = call(part, "Get nearest zero crossing", 1, 0.0025)
    found = start_zero
    probe = start_zero + period
    following = call(part, "Get nearest zero crossing", 1, probe)
    count = 0
    distance = math.nan
    while not math.isnan(found) and found < 0.0275:
        while following == found:
            probe += period
            following = call(part, "Get nearest zero crossing", 1, probe)
        distance = following - start_zero
        count += 1
        found = following
    return count / distance


def voiced_speech(speech):
    filtered = call(speech, "Filter (stop Hann band)", 0, 34, 0.1)
    grid = call(filtered, "To TextGrid (silences)", 50, 0.003, -25, 0.1, 0.1, "silence", "sounding")
    parts = call([filtered, grid], "Extract intervals where", 1, "no", "does not contain", "silence")
    parts = parts if isinstance(parts, list) else [parts]
    loud = call(parts, "Concatenate") if len(parts) > 1 else parts[0]
    limit = call(loud, "Get power in air") * 0.3
    end = call(loud, "Get end time")
    chunks = [call("Create Sound from formula", "vuoto", 1, 0, 0.001, speech.sampling_frequency, "0")]
    left = 0.0
    right = left + 0.03
    while right < end - 0.03:
        part = call(loud, "Extract part", left, right, "Rectangular", 1.0, "no")
        if call(part, "Get power in air") > limit:
            rate = zero_crossing_rate(part)
            if not math.isnan(rate) and rate < 3000:
                chunks.append(part)
        left += 0.03
        right = left + 0.03
    return call(chunks, "Concatenate")


def cpps(sound):
    cepstrogram = call(sound, "To PowerCepstrogram", 60, 0.002, 5000, 50)
    return call(
        cepstrogram, "Get CPPS", "no", 0.01, 0.001, 60, 330, 0.05,
        "Parabolic", 0.001, 0, "Straight", "Robust",
    )


def slope_and_tilt(sound):
    if sound.sampling_frequency < 20000:
        return math.nan, math.nan
    curve = call(sound, "To Ltas", 1)
    slope = call(curve, "Get slope", 0, 1000, 1000, 10000, "energy")
    line = call(curve, "Compute trend line", 1, 10000)
    return slope, call(line, "Get slope", 0, 1000, 1000, 10000, "energy")


def gne(sound):
    return call(call(sound, "To Harmonicity (gne)", 500, 4500, 1000, 80), "Get maximum")


def spectral_breathiness(sound):
    """HFNO-6000, HNR di Dejonckere e H1-H2 su finestre di 0,1 s."""
    if sound.sampling_frequency < 11000:
        return {}
    hfno, hnrd, h1h2 = [], [], []
    windows = math.floor(call(sound, "Get total duration") / 0.1 + 1e-9)
    for index in range(windows):
        part = call(sound, "Extract part", index * 0.1, (index + 1) * 0.1, "rectangular", 1, "yes")
        spectrum = call(part, "To Spectrum", "yes")
        curve = call(spectrum, "To Ltas (1-to-1)")
        minimum = call(curve, "Get minimum", 0, 10000, "None")
        call(curve, "Formula", f"self - ({minimum})")
        if sound.sampling_frequency >= 19800:
            low = call(curve, "Get mean", 0, 6000, "energy")
            hfno.append(low / call(curve, "Get mean", 6000, 10000, "energy"))
        cepstrogram = call(part, "To PowerCepstrogram", 60, 0.002, 5000, 50)
        middle = index * 0.1 + 0.05
        cepstrum = call(cepstrogram, "To PowerCepstrum (slice)", middle)
        flat = call(cepstrum, "Subtract trend", 0.001, 0, "Straight", "Robust")
        f0_cepstral = 1 / call(flat, "Get quefrency of peak", 60, 400, "Parabolic")
        smooth = call(spectrum, "To Ltas", 6)
        f0 = call(smooth, "Get frequency of maximum", f0_cepstral - 20, f0_cepstral + 20, "None")
        first = math.ceil(500 / f0)
        peaks = [
            call(curve, "Get maximum", h * f0 - 20, h * f0 + 20, "None")
            for h in range(first, math.floor(1500 / f0) + 1)
        ]
        valleys = [
            call(curve, "Get minimum", h * f0 + 20, (h + 1) * f0 - 20, "None")
            for h in range(first, math.floor(1500 / f0_cepstral))
        ]
        if peaks and valleys:
            hnrd.append(sum(peaks) / len(peaks) - sum(valleys) / len(valleys))
        h1 = call(smooth, "Get maximum", f0 - 20, f0 + 20, "None")
        h2 = call(smooth, "Get maximum", 2 * f0 - 20, 2 * f0 + 20, "None")
        h1h2.append(h1 - h2)

    def average(values):
        return sum(values) / len(values) if values else math.nan

    return {"hfno": average(hfno), "hnrd": average(hnrd), "h1h2": average(h1h2)}


def vowel_measures(vowel):
    first = call(vowel, "To Pitch", 0.01, 60, 700)
    q1 = call(first, "Get quantile", 0, 0, 0.25, "Hertz")
    q3 = call(first, "Get quantile", 0, 0, 0.75, "Hertz")
    if math.isnan(q1):
        floor, ceiling = 70, 600
    else:
        floor, ceiling = max(60, math.floor(q1 * 0.75 + 0.5)), math.floor(q3 * 1.5 + 0.5)
    track = call(vowel, "To Pitch (cc)", 0, floor, 15, "no", 0.03, 0.45, 0.01, 0.35, 0.14, ceiling)
    points = call([vowel, track], "To PointProcess (cc)")
    report = call([vowel, track, points], "Voice report", 0, 0, floor, ceiling, 1.3, 1.6, 0.03, 0.45)
    slope, tilt = slope_and_tilt(vowel)
    formant = call(vowel, "To Formant (burg)", 0.01, 5, 5500, 0.025, 50)
    return {
        "floor": floor,
        "ceiling": ceiling,
        "f0Mean": call(track, "Get mean", 0, 0, "Hertz"),
        "f0Sd": call(track, "Get standard deviation", 0, 0, "Hertz"),
        "hnr": number_after(report, "Mean harmonics-to-noise ratio:"),
        "jitterLocal": number_after(report, "Jitter (local):"),
        "jitterPpq5": number_after(report, "Jitter (ppq5):"),
        "shimmerLocal": number_after(report, "Shimmer (local):"),
        "shimmerDb": number_after(report, "Shimmer (local, dB):"),
        "breaksDegree": number_after(report, "Degree of voice breaks:"),
        "psd": call(points, "Get stdev period", 0, 0, 0.0001, 0.02, 1.3),
        "cpps": cpps(vowel),
        "gne": gne(vowel),
        "slope": slope,
        "tilt": tilt,
        "f1": call(formant, "Get quantile", 1, 0, 0, "hertz", 0.5),
        "f2": call(formant, "Get quantile", 2, 0, 0, "hertz", 0.5),
        **spectral_breathiness(vowel),
    }


def combined(speech, vowel):
    vowel = call(vowel, "Filter (stop Hann band)", 0, 34, 0.1)
    voiced = voiced_speech(speech)
    duration = call(vowel, "Get total duration")
    if duration > 3:
        vowel = call(vowel, "Extract part", duration - 3, duration, "rectangular", 1, "no")
    sample = call([voiced, vowel], "Concatenate")
    points = call(sample, "To PointProcess (periodic, cc)", 50, 400)
    shimmer = 100 * call([sample, points], "Get shimmer (local)", 0, 0, 0.0001, 0.02, 1.3, 1.6)
    shimmer_db = call([sample, points], "Get shimmer (local_dB)", 0, 0, 0.0001, 0.02, 1.3, 1.6)
    jitter = 100 * call(points, "Get jitter (local)", 0, 0, 0.0001, 0.02, 1.3)
    psd = call(points, "Get stdev period", 0, 0, 0.0001, 0.02, 1.3)
    track = call(sample, "To Pitch (cc)", 0, 75, 15, "no", 0.03, 0.45, 0.01, 0.35, 0.14, 600)
    points_hnr = call([sample, track], "To PointProcess (cc)")
    report = call([sample, track, points_hnr], "Voice report", 0, 0, 75, 600, 1.3, 1.6, 0.03, 0.45)
    hnr = number_after(report, "Mean harmonics-to-noise ratio:")
    slope, tilt = slope_and_tilt(sample)
    m = {
        "voicedDuration": call(voiced, "Get total duration"),
        "cpps": cpps(sample),
        "hnr": hnr,
        "shimmerLocal": shimmer,
        "shimmerDb": shimmer_db,
        "jitterLocal": jitter,
        "psd": psd,
        "slope": slope,
        "tilt": tilt,
        "gne": gne(sample),
        **spectral_breathiness(sample),
    }
    m["avqi"] = 2.8902 * (
        4.152 - 0.177 * m["cpps"] - 0.006 * hnr - 0.037 * shimmer
        + 0.941 * shimmer_db + 0.01 * slope + 0.093 * tilt
    )
    m["abi"] = 2.9257400394 * (
        5.0447730915 - 0.172 * m["cpps"] - 0.193 * jitter - 1.283 * m["gne"]
        - 0.396 * m["hfno"] + 0.01 * m["hnrd"] + 0.017 * m["h1h2"]
        + 1.473 * shimmer_db - 0.088 * shimmer - 68.295 * psd
    )
    return m


def main():
    folder = Path(sys.argv[1])
    inputs = json.loads((folder / 'misure.json').read_text(encoding='utf-8'))
    limits = {'f0Mean': 0.2, 'hnr': 0.2, 'jitterPpq5': 0.05, 'shimmerLocal': 0.2, 'cpps': 0.3, 'avqi': 0.08}
    errors = {measure: [] for measure in limits}
    report = [
        '# Confronto strumentale con Praat', '',
        f'Praat {parselmouth.PRAAT_VERSION} tramite Parselmouth {parselmouth.__version__}.',
        'Differenze assolute sui medesimi campioni PCM mono a 44,1 kHz. Soglie di regressione software, non cliniche.', '',
        '| Campione | F0 (Hz) | HNR (dB) | jitter PPQ5 (punti %) | shimmer locale (punti %) | CPPS (dB) | AVQI |',
        '|---|---:|---:|---:|---:|---:|---:|',
    ]
    for name, values in inputs.items():
        vowel = parselmouth.Sound(str(folder / f'{name}.wav'))
        expected = vowel_measures(vowel)
        if 'avqi' in values:
            speech = parselmouth.Sound(str(folder / 'sequenza.wav'))
            expected['avqi'] = combined(speech, vowel)['avqi']
        row = [name]
        for key in limits:
            if key not in values:
                row.append('–')
                continue
            error = abs(values[key] - expected[key])
            if not math.isfinite(error):
                raise ValueError(f'Misura non disponibile: {name} {key}')
            errors[key].append(error)
            row.append(f'{error:.5f}')
        report.append('| ' + ' | '.join(row) + ' |')
    for label, cells in [('Massimo', [max(errors[k]) for k in limits]), ('Tolleranza', list(limits.values()))]:
        report.append('| ' + label + ' | ' + ' | '.join(f'{x:.5f}' for x in cells) + ' |')
    report.extend(['', 'Procedura: `node test/corpus.cjs`, poi `python test/praat.py build/praat` con `praat-parselmouth==0.4.7`.',
        'Il generatore fissa parametri e semi. Le vocali sono sintetiche; la sequenza è una serie di vocali, non parlato italiano.',
        'Il confronto AVQI riguarda il solo algoritmo su tre coppie artificiali. Non verifica la soglia italiana, ABI, la catena di acquisizione o l’affidabilità su pazienti.',
        'Non è una revisione indipendente. I parametri dei due metodi sono allineati esplicitamente nei sorgenti.'])
    print('\n'.join(report[:15]))
    Path('docs/PRAAT.md').write_text('\n'.join(report) + '\n', encoding='utf-8')
    if any(max(errors[k]) > limits[k] for k in limits):
        raise SystemExit('Scarto sopra tolleranza')


if __name__ == '__main__':
    main()
