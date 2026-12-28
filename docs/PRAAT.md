# Confronto strumentale con Praat

Praat 6.1.38 tramite Parselmouth 0.4.7.
Differenze assolute sui medesimi campioni PCM mono a 44,1 kHz. Soglie di regressione software, non cliniche.

| Campione | F0 (Hz) | HNR (dB) | jitter PPQ5 (punti %) | shimmer locale (punti %) | CPPS (dB) | AVQI |
|---|---:|---:|---:|---:|---:|---:|
| grave | 0.00000 | 0.00040 | 0.00033 | 0.00049 | 0.00000 | 0.00191 |
| media | 0.00000 | 0.00028 | 0.00038 | 0.00026 | 0.00000 | 0.00002 |
| acuta | 0.00000 | 0.00044 | 0.00042 | 0.00324 | 0.00000 | – |
| instabile | 0.00000 | 0.00007 | 0.00022 | 0.00048 | 0.00000 | – |
| modulata | 0.00000 | 0.00015 | 0.00001 | 0.00022 | 0.00000 | – |
| soffiata | 0.00000 | 0.00016 | 0.00050 | 0.00022 | 0.00000 | 0.00367 |
| Massimo | 0.00000 | 0.00044 | 0.00050 | 0.00324 | 0.00000 | 0.00367 |
| Tolleranza | 0.20000 | 0.20000 | 0.05000 | 0.20000 | 0.30000 | 0.08000 |

Procedura: `node test/corpus.cjs`, poi `python test/praat.py build/praat` con `praat-parselmouth==0.4.7`.
Il generatore fissa parametri e semi. Le vocali sono sintetiche; la sequenza è una serie di vocali, non parlato italiano.
Il confronto AVQI riguarda il solo algoritmo su tre coppie artificiali. Non verifica la soglia italiana, ABI, la catena di acquisizione o l’affidabilità su pazienti.
Non è una revisione indipendente. I parametri dei due metodi sono allineati esplicitamente nei sorgenti.
