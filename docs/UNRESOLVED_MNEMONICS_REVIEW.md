# Unresolved measurement mnemonics — review queue

Generated 2026-09-25 from `/Users/evaristo_ariza/Side_Projects/PINN/Well_logs` (LAS + DLIS header/structure inventory).

These mnemonics resolve to **no ClastOS measurement and no PWLS property** for
every (description, unit) combination they appear with, after the full resolver
cascade (mnemonic → PWLS → synthetic-prefix → description+unit/native-concept →
native PWLS identity). Each needs a human decision; the description/unit columns
are the evidence to decide with.

## How to resolve each

- **alias →** map this raw mnemonic to an *existing* ClastOS measurement.
- **new measurement →** define a new curated ClastOS measurement for this quantity.
- **ignore →** not a measurement (QC flag, tool housekeeping, waveform/statistic).

## Summary
- Unresolved mnemonics: **620**
- Carrying an `LFP_` synthetic prefix: 112

## Highest impact first (by wells covered)

| # | Mnemonic | Description | Unit | Unit family | Wells | Formats | Decision |
|---|---|---|---|---|---|---|---|
| 1 | `KLOGH` | 10**(2+8*PHIF-9*VSH) | MD, mD | permeability | 20 | dlis, las |  |
| 2 | `TCTI` | Total circulating time | h |  | 9 | dlis |  |
| 3 | `TORQUEAV` |  | kJ |  | 9 | dlis |  |
| 4 | `V2AVGXYM` | Valid2 Average Lateral Vibration - RMS |  |  | 9 | dlis |  |
| 5 | `V2AVGZM2` | OnTrak Average Axial Vibration - RMS |  |  | 9 | dlis |  |
| 6 | `V2MAXXYM` | Valid2 Maximum Lateral Vibration - RMS |  |  | 9 | dlis |  |
| 7 | `V2MAXZM2` | OnTrak Maximum Axial Vibration - RMS |  |  | 9 | dlis |  |
| 8 | `V2MINXYM` | Valid2 Minimum Lateral Vibration - RMS |  |  | 9 | dlis |  |
| 9 | `V2MINZM2` |  |  |  | 9 | dlis |  |
| 10 | `V2SEVXYM` | Valid2 Lateral Vibration Severity Level |  |  | 9 | dlis |  |
| 11 | `V2SEVZM` | Valid2 Axial Vibration Severity Level |  |  | 9 | dlis |  |
| 12 | `AT2GTFM` |  | deg |  | 8 | dlis |  |
| 13 | `CDOL` | Dolomite content |  |  | 8 | dlis |  |
| 14 | `DLAFM` | Density Long Spaced Apparent Filtered | g/cm3 | density | 8 | dlis |  |
| 15 | `DSAFM` | Density Short Spaced Apparent Filtered | g/cm3 | density | 8 | dlis |  |
| 16 | `EPNA` | Neo-Pentane | ppm | salinity | 8 | dlis |  |
| 17 | `HSA` | Hydrogen Sulfide average |  |  | 8 | dlis |  |
| 18 | `HSX` | Hydrogen Sulfide maximum |  |  | 8 | dlis |  |
| 19 | `KLOGH_NEW` | KLOGH_new:EXTERNAL:rC:NONE:v1 | UNKNOWN |  | 8 | las |  |
| 20 | `NFBFM` | Neutron Far Base Filtered | 1/s |  | 8 | dlis |  |
| 21 | `NNBFM` | Neutron Near Base Filtered | 1/s |  | 8 | dlis |  |
| 22 | `SHK2_RT` | ARC Shock Level, Real-Time | ---- |  | 8 | las |  |
| 23 | `WLCL` | Cut Fluorescence Code |  |  | 8 | dlis |  |
| 24 | `WLFL` | Natural Fluorescence Code |  |  | 8 | dlis |  |
| 25 | `CORCMB11` | 11 kHZ DTC Correlogram |  |  | 6 | dlis |  |
| 26 | `DTHM` | Delta-T High Frequency - Memory | us/ft | sonic | 6 | dlis |  |
| 27 | `FPPG` | Formation pore pressure gradient | sg | density | 6 | dlis |  |
| 28 | `PRES_MOBL` | PRES_MOBL:PRESSURE:rC:LW00:v1 | MD/CP, mD/cP |  | 6 | las |  |
| 29 | `PRES_QUAL` | PRES_QUAL:PRESSURE:rC:LW00:v1 | UNITLESS, unitless |  | 6 | las |  |
| 30 | `PRES_TST_NO` | PRES_TST_NO:PRESSURE:rC:0001:v1 | UNITLESS, unitless |  | 6 | las |  |
| 31 | `SVHM` | Semblance Value High Frequency - Memory | unitless |  | 6 | dlis |  |
| 32 | `TOD7_DL` | Time of Day | s |  | 6 | dlis |  |
| 33 | `TRGNIMH` |  |  |  | 6 | dlis |  |
| 34 | `TRWAVF11` | 11 kHz compressional filtered Waveform |  |  | 6 | dlis |  |
| 35 | `TRWVI11` |  |  |  | 6 | dlis |  |
| 36 | `CORCMBQ4` |  |  |  | 5 | dlis |  |
| 37 | `CORCMBQ8` |  |  |  | 5 | dlis |  |
| 38 | `SCDV` | Speed Corrected Depth Velocity | ft/h |  | 5 | dlis |  |
| 39 | `SVC` | Multifrequency compressional S | unitless |  | 5 | dlis |  |
| 40 | `TRGNIQH` |  |  |  | 5 | dlis |  |
| 41 | `TRGNIQL` |  |  |  | 5 | dlis |  |
| 42 | `TRWAVFQ4` |  |  |  | 5 | dlis |  |
| 43 | `TRWVIQ4` |  |  |  | 5 | dlis |  |
| 44 | `TRWVIQ8` |  |  |  | 5 | dlis |  |
| 45 | `TTC` | Compressional traveltime | us |  | 5 | dlis |  |
| 46 | `SAT201IC_BHOF` |  |  |  | 4 | las |  |
| 47 | `SAT201IC_BVW` |  |  |  | 4 | las |  |
| 48 | `SAT201IC_FCOR` |  |  |  | 4 | las |  |
| 49 | `SAT201IC_NCOR` |  |  |  | 4 | las |  |
| 50 | `SAT201IC_SW` |  |  |  | 4 | las |  |
| 51 | `SAT201SI_IRAT` | (RST-D)                 (6in)                   Inelastic Ratio |  |  | 4 | las |  |
| 52 | `SAT201SI_RSCF` | (RST-D)                 (6in)                   Far Detector Effective |  |  | 4 | las |  |
| 53 | `SAT201SI_RSCN` | (RST-D)                 (6in)                   Near Detector Effectiv |  |  | 4 | las |  |
| 54 | `SVS` | Semblance value shear, post processed | unitless |  | 4 | dlis |  |
| 55 | `AMU1` | M/Z=  1 | UNKN |  | 3 | las |  |
| 56 | `AMU10` | M/Z= 10 | UNKN |  | 3 | las |  |
| 57 | `AMU100` | M/Z=100 | UNKN |  | 3 | las |  |
| 58 | `AMU101` | M/Z=101 | UNKN |  | 3 | las |  |
| 59 | `AMU102` | M/Z=102 | UNKN |  | 3 | las |  |
| 60 | `AMU103` | M/Z=103 | UNKN |  | 3 | las |  |
| 61 | `AMU104` | M/Z=104 | UNKN |  | 3 | las |  |
| 62 | `AMU105` | M/Z=105 | UNKN |  | 3 | las |  |
| 63 | `AMU106` | M/Z=106 | UNKN |  | 3 | las |  |
| 64 | `AMU107` | M/Z=107 | UNKN |  | 3 | las |  |
| 65 | `AMU108` | M/Z=108 | UNKN |  | 3 | las |  |
| 66 | `AMU109` | M/Z=109 | UNKN |  | 3 | las |  |
| 67 | `AMU11` | M/Z= 11 | UNKN |  | 3 | las |  |
| 68 | `AMU110` | M/Z=110 | UNKN |  | 3 | las |  |
| 69 | `AMU111` | M/Z=111 | UNKN |  | 3 | las |  |
| 70 | `AMU112` | M/Z=112 | UNKN |  | 3 | las |  |
| 71 | `AMU113` | M/Z=113 | UNKN |  | 3 | las |  |
| 72 | `AMU114` | M/Z=114 | UNKN |  | 3 | las |  |
| 73 | `AMU115` | M/Z=115 | UNKN |  | 3 | las |  |
| 74 | `AMU116` | M/Z=116 | UNKN |  | 3 | las |  |
| 75 | `AMU117` | M/Z=117 | UNKN |  | 3 | las |  |
| 76 | `AMU118` | M/Z=118 | UNKN |  | 3 | las |  |
| 77 | `AMU119` | M/Z=119 | UNKN |  | 3 | las |  |
| 78 | `AMU12` | M/Z= 12 | UNKN |  | 3 | las |  |
| 79 | `AMU120` | M/Z=120 | UNKN |  | 3 | las |  |
| 80 | `AMU121` | M/Z=121 | UNKN |  | 3 | las |  |

## Grouped by mnemonic family (batch review)

### Family `AMU` — 179 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `AMU1` | M/Z=  1 | UNKN | 3 |  |
| `AMU10` | M/Z= 10 | UNKN | 3 |  |
| `AMU100` | M/Z=100 | UNKN | 3 |  |
| `AMU101` | M/Z=101 | UNKN | 3 |  |
| `AMU102` | M/Z=102 | UNKN | 3 |  |
| `AMU103` | M/Z=103 | UNKN | 3 |  |
| `AMU104` | M/Z=104 | UNKN | 3 |  |
| `AMU105` | M/Z=105 | UNKN | 3 |  |
| `AMU106` | M/Z=106 | UNKN | 3 |  |
| `AMU107` | M/Z=107 | UNKN | 3 |  |
| `AMU108` | M/Z=108 | UNKN | 3 |  |
| `AMU109` | M/Z=109 | UNKN | 3 |  |
| `AMU11` | M/Z= 11 | UNKN | 3 |  |
| `AMU110` | M/Z=110 | UNKN | 3 |  |
| `AMU111` | M/Z=111 | UNKN | 3 |  |
| `AMU112` | M/Z=112 | UNKN | 3 |  |
| `AMU113` | M/Z=113 | UNKN | 3 |  |
| `AMU114` | M/Z=114 | UNKN | 3 |  |
| `AMU115` | M/Z=115 | UNKN | 3 |  |
| `AMU116` | M/Z=116 | UNKN | 3 |  |
| `AMU117` | M/Z=117 | UNKN | 3 |  |
| `AMU118` | M/Z=118 | UNKN | 3 |  |
| `AMU119` | M/Z=119 | UNKN | 3 |  |
| `AMU12` | M/Z= 12 | UNKN | 3 |  |
| `AMU120` | M/Z=120 | UNKN | 3 |  |
| `AMU121` | M/Z=121 | UNKN | 3 |  |
| `AMU122` | M/Z=122 | UNKN | 3 |  |
| `AMU123` | M/Z=123 | UNKN | 3 |  |
| `AMU124` | M/Z=124 | UNKN | 3 |  |
| `AMU125` | M/Z=125 | UNKN | 3 |  |
| `AMU126` | M/Z=126 | UNKN | 3 |  |
| `AMU127` | M/Z=127 | UNKN | 3 |  |
| `AMU128` | M/Z=128 | UNKN | 3 |  |
| `AMU129` | M/Z=129 | UNKN | 3 |  |
| `AMU13` | M/Z= 13 | UNKN | 3 |  |
| `AMU130` | M/Z=130 | UNKN | 3 |  |
| `AMU131` | M/Z=131 | UNKN | 3 |  |
| `AMU132` | M/Z=132 | UNKN | 3 |  |
| `AMU133` | M/Z=133 | UNKN | 3 |  |
| `AMU134` | M/Z=134 | UNKN | 3 |  |
| `AMU135` | M/Z=135 | UNKN | 3 |  |
| `AMU136` | M/Z=136 | UNKN | 3 |  |
| `AMU137` | M/Z=137 | UNKN | 3 |  |
| `AMU138` | M/Z=138 | UNKN | 3 |  |
| `AMU139` | M/Z=139 | UNKN | 3 |  |
| `AMU14` | M/Z= 14 | UNKN | 3 |  |
| `AMU140` | M/Z=140 | UNKN | 3 |  |
| `AMU141` | M/Z=141 | UNKN | 3 |  |
| `AMU142` | M/Z=142 | UNKN | 3 |  |
| `AMU143` | M/Z=143 | UNKN | 3 |  |
| `AMU144` | M/Z=144 | UNKN | 3 |  |
| `AMU145` | M/Z=145 | UNKN | 3 |  |
| `AMU146` | M/Z=146 | UNKN | 3 |  |
| `AMU147` | M/Z=147 | UNKN | 3 |  |
| `AMU148` | M/Z=148 | UNKN | 3 |  |
| `AMU149` | M/Z=149 | UNKN | 3 |  |
| `AMU15` | M/Z= 15 | UNKN | 3 |  |
| `AMU150` | M/Z=150 | UNKN | 3 |  |
| `AMU151` | M/Z=151 | UNKN | 3 |  |
| `AMU152` | M/Z=152 | UNKN | 3 |  |
| `AMU153` | M/Z=153 | UNKN | 3 |  |
| `AMU154` | M/Z=154 | UNKN | 3 |  |
| `AMU155` | M/Z=155 | UNKN | 3 |  |
| `AMU156` | M/Z=156 | UNKN | 3 |  |
| `AMU157` | M/Z=157 | UNKN | 3 |  |
| `AMU158` | M/Z=158 | UNKN | 3 |  |
| `AMU159` | M/Z=159 | UNKN | 3 |  |
| `AMU16` | M/Z= 16 | UNKN | 3 |  |
| `AMU160` | M/Z=160 | UNKN | 3 |  |
| `AMU161` | M/Z=161 | UNKN | 3 |  |
| `AMU162` | M/Z=162 | UNKN | 3 |  |
| `AMU163` | M/Z=163 | UNKN | 3 |  |
| `AMU164` | M/Z=164 | UNKN | 3 |  |
| `AMU165` | M/Z=165 | UNKN | 3 |  |
| `AMU166` | M/Z=166 | UNKN | 3 |  |
| `AMU167` | M/Z=167 | UNKN | 3 |  |
| `AMU168` | M/Z=168 | UNKN | 3 |  |
| `AMU169` | M/Z=169 | UNKN | 3 |  |
| `AMU17` | M/Z= 17 | UNKN | 3 |  |
| `AMU170` | M/Z=170 | UNKN | 3 |  |
| `AMU171` | M/Z=171 | UNKN | 3 |  |
| `AMU172` | M/Z=172 | UNKN | 3 |  |
| `AMU173` | M/Z=173 | UNKN | 3 |  |
| `AMU174` | M/Z=174 | UNKN | 3 |  |
| `AMU175` | M/Z=175 | UNKN | 3 |  |
| `AMU176` | M/Z=176 | UNKN | 3 |  |
| `AMU177` | M/Z=177 | UNKN | 3 |  |
| `AMU178` | M/Z=178 | UNKN | 3 |  |
| `AMU179` | M/Z=179 | UNKN | 3 |  |
| `AMU18` | M/Z= 18 | UNKN | 3 |  |
| `AMU180` | M/Z=180 | UNKN | 3 |  |
| `AMU19` | M/Z= 19 | UNKN | 3 |  |
| `AMU2` | M/Z=  2 | UNKN | 3 |  |
| `AMU20` | M/Z= 20 | UNKN | 3 |  |
| `AMU21` | M/Z= 21 | UNKN | 3 |  |
| `AMU22` | M/Z= 22 | UNKN | 3 |  |
| `AMU23` | M/Z= 23 | UNKN | 3 |  |
| `AMU24` | M/Z= 24 | UNKN | 3 |  |
| `AMU25` | M/Z= 25 | UNKN | 3 |  |
| `AMU26` | M/Z= 26 | UNKN | 3 |  |
| `AMU27` | M/Z= 27 | UNKN | 3 |  |
| `AMU28` | M/Z= 28 | UNKN | 3 |  |
| `AMU29` | M/Z= 29 | UNKN | 3 |  |
| `AMU3` | M/Z=  3 | UNKN | 3 |  |
| `AMU30` | M/Z= 30 | UNKN | 3 |  |
| `AMU31` | M/Z= 31 | UNKN | 3 |  |
| `AMU32` | M/Z= 32 | UNKN | 3 |  |
| `AMU33` | M/Z= 33 | UNKN | 3 |  |
| `AMU34` | M/Z= 34 | UNKN | 3 |  |
| `AMU35` | M/Z= 35 | UNKN | 3 |  |
| `AMU36` | M/Z= 36 | UNKN | 3 |  |
| `AMU37` | M/Z= 37 | UNKN | 3 |  |
| `AMU38` | M/Z= 38 | UNKN | 3 |  |
| `AMU39` | M/Z= 39 | UNKN | 3 |  |
| `AMU40` | M/Z= 40 | UNKN | 3 |  |
| `AMU41` | M/Z= 41 | UNKN | 3 |  |
| `AMU42` | M/Z= 42 | UNKN | 3 |  |
| `AMU43` | M/Z= 43 | UNKN | 3 |  |
| `AMU44` | M/Z= 44 | UNKN | 3 |  |
| `AMU45` | M/Z= 45 | UNKN | 3 |  |
| `AMU46` | M/Z= 46 | UNKN | 3 |  |
| `AMU47` | M/Z= 47 | UNKN | 3 |  |
| `AMU48` | M/Z= 48 | UNKN | 3 |  |
| `AMU49` | M/Z= 49 | UNKN | 3 |  |
| `AMU5` | M/Z=  5 | UNKN | 3 |  |
| `AMU50` | M/Z= 50 | UNKN | 3 |  |
| `AMU51` | M/Z= 51 | UNKN | 3 |  |
| `AMU52` | M/Z= 52 | UNKN | 3 |  |
| `AMU53` | M/Z= 53 | UNKN | 3 |  |
| `AMU54` | M/Z= 54 | UNKN | 3 |  |
| `AMU55` | M/Z= 55 | UNKN | 3 |  |
| `AMU56` | M/Z= 56 | UNKN | 3 |  |
| `AMU57` | M/Z= 57 | UNKN | 3 |  |
| `AMU58` | M/Z= 58 | UNKN | 3 |  |
| `AMU59` | M/Z= 59 | UNKN | 3 |  |
| `AMU6` | M/Z=  6 | UNKN | 3 |  |
| `AMU60` | M/Z= 60 | UNKN | 3 |  |
| `AMU61` | M/Z= 61 | UNKN | 3 |  |
| `AMU62` | M/Z= 62 | UNKN | 3 |  |
| `AMU63` | M/Z= 63 | UNKN | 3 |  |
| `AMU64` | M/Z= 64 | UNKN | 3 |  |
| `AMU65` | M/Z= 65 | UNKN | 3 |  |
| `AMU66` | M/Z= 66 | UNKN | 3 |  |
| `AMU67` | M/Z= 67 | UNKN | 3 |  |
| `AMU68` | M/Z= 68 | UNKN | 3 |  |
| `AMU69` | M/Z= 69 | UNKN | 3 |  |
| `AMU7` | M/Z=  7 | UNKN | 3 |  |
| `AMU70` | M/Z= 70 | UNKN | 3 |  |
| `AMU71` | M/Z= 71 | UNKN | 3 |  |
| `AMU72` | M/Z= 72 | UNKN | 3 |  |
| `AMU73` | M/Z= 73 | UNKN | 3 |  |
| `AMU74` | M/Z= 74 | UNKN | 3 |  |
| `AMU75` | M/Z= 75 | UNKN | 3 |  |
| `AMU76` | M/Z= 76 | UNKN | 3 |  |
| `AMU77` | M/Z= 77 | UNKN | 3 |  |
| `AMU78` | M/Z= 78 | UNKN | 3 |  |
| `AMU79` | M/Z= 79 | UNKN | 3 |  |
| `AMU8` | M/Z=  8 | UNKN | 3 |  |
| `AMU80` | M/Z= 80 | UNKN | 3 |  |
| `AMU81` | M/Z= 81 | UNKN | 3 |  |
| `AMU82` | M/Z= 82 | UNKN | 3 |  |
| `AMU83` | M/Z= 83 | UNKN | 3 |  |
| `AMU84` | M/Z= 84 | UNKN | 3 |  |
| `AMU85` | M/Z= 85 | UNKN | 3 |  |
| `AMU86` | M/Z= 86 | UNKN | 3 |  |
| `AMU87` | M/Z= 87 | UNKN | 3 |  |
| `AMU88` | M/Z= 88 | UNKN | 3 |  |
| `AMU89` | M/Z= 89 | UNKN | 3 |  |
| `AMU9` | M/Z=  9 | UNKN | 3 |  |
| `AMU90` | M/Z= 90 | UNKN | 3 |  |
| `AMU91` | M/Z= 91 | UNKN | 3 |  |
| `AMU92` | M/Z= 92 | UNKN | 3 |  |
| `AMU93` | M/Z= 93 | UNKN | 3 |  |
| `AMU94` | M/Z= 94 | UNKN | 3 |  |
| `AMU95` | M/Z= 95 | UNKN | 3 |  |
| `AMU96` | M/Z= 96 | UNKN | 3 |  |
| `AMU97` | M/Z= 97 | UNKN | 3 |  |
| `AMU98` | M/Z= 98 | UNKN | 3 |  |
| `AMU99` | M/Z= 99 | UNKN | 3 |  |
### Family `LFP` — 112 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `LFP_AI` | LFP_AI:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_AI_B` | LFP_AI_B:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_AI_G` | LFP_AI_G:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_AI_LOG` | LFP_AI_LOG:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_AI_O` | LFP_AI_O:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_AI_V` | LFP_AI_V:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_API` | LFP_API:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_BADDATA` | LFP_BADDATA:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_COAL` | LFP_COAL:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_EI_HILT_B` | LFP_EI_HILT_B:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_EI_HILT_G` | LFP_EI_HILT_G:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_EI_HILT_O` | LFP_EI_HILT_O:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_EI_HILT_V` | LFP_EI_HILT_V:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_GAS` | LFP_GAS:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_GOR` | LFP_GOR:GeologLFP:rC:NONE:v1 | scm(15C)/scmUN | 1 |  |
| `LFP_GRMAX` | LFP_GRMAX:GeologLFP:rC:NONE:v1 | API | 1 |  |
| `LFP_GRMIN` | LFP_GRMIN:GeologLFP:rC:NONE:v1 | API | 1 |  |
| `LFP_KFLG` | LFP_KFLG:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KFLMF` | LFP_KFLMF:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KFLO` | LFP_KFLO:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KFLW` | LFP_KFLW:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KROCKV` | LFP_KROCKV:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KRROCKV` | LFP_KRROCKV:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KSKEL` | LFP_KSKEL:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_KVROCKV` | LFP_KVROCKV:GeologLFP:rC:NONE:v1 | GPa | 1 |  |
| `LFP_MODEL` | LFP_MODEL:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_OIL` | LFP_OIL:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_RHOFLE` | LFP_RHOFLE:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOFLEC` | LFP_RHOFLEC:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOFLEWC` | LFP_RHOFLEWC:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOFLT` | LFP_RHOFLT:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOFLTC` | LFP_RHOFLTC:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOFLTWC` | LFP_RHOFLTWC:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOHA` | LFP_RHOHA:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOHW` | LFP_RHOHW:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOMA` | LFP_RHOMA:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOMANC` | LFP_RHOMANC:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOMF` | LFP_RHOMF:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOO` | LFP_RHOO:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RHOW` | LFP_RHOW:GeologLFP:rC:NONE:v1 | g/cm3 | 1 |  |
| `LFP_RW` | LFP_RW:GeologLFP:rC:NONE:v1 | ohm.m | 1 |  |
| `LFP_SAND` | LFP_SAND:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SANDC` | LFP_SANDC:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SANDWC` | LFP_SANDWC:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_B_F` | LFP_SEIS_SYNT_R30_B_F:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_B_N` | LFP_SEIS_SYNT_R30_B_N:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_G_F` | LFP_SEIS_SYNT_R30_G_F:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_G_N` | LFP_SEIS_SYNT_R30_G_N:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_O_F` | LFP_SEIS_SYNT_R30_O_F:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_O_N` | LFP_SEIS_SYNT_R30_O_N:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_V_F` | LFP_SEIS_SYNT_R30_V_F:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SEIS_SYNT_R30_V_N` | LFP_SEIS_SYNT_R30_V_N:PETROWORKS:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SGG_G` | LFP_SGG_G:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SGG_O` | LFP_SGG_O:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SGT` | LFP_SGT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SGT_SUBST` | LFP_SGT_SUBST:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SI` | LFP_SI:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_SI_LOG` | LFP_SI_LOG:GeologLFP:rC:NONE:v1 | kPa.s/m | 1 |  |
| `LFP_SOT` | LFP_SOT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SOT_SUBST` | LFP_SOT_SUBST:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SUBST` | LFP_SUBST:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_SWECNC` | LFP_SWECNC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SWTCNC` | LFP_SWTCNC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOGT` | LFP_SXOGT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFE` | LFP_SXOMFE:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFEC` | LFP_SXOMFEC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFEWC` | LFP_SXOMFEWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFT` | LFP_SXOMFT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFTC` | LFP_SXOMFTC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMFTWC` | LFP_SXOMFTWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMIXE` | LFP_SXOMIXE:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMIXEC` | LFP_SXOMIXEC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMIXT` | LFP_SXOMIXT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOMIXTC` | LFP_SXOMIXTC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOOT` | LFP_SXOOT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWE` | LFP_SXOWE:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWEC` | LFP_SXOWEC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWEWC` | LFP_SXOWEWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWT` | LFP_SXOWT:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWTC` | LFP_SXOWTC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_SXOWTWC` | LFP_SXOWTWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_TVDML` | LFP_TVDML:GeologLFP:rC:NONE:v1 | meters | 1 |  |
| `LFP_VCARBC` | LFP_VCARBC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VCARBWC` | LFP_VCARBWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VP` | LFP_VP:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VPG` | LFP_VPG:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VPO` | LFP_VPO:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VPVS` | LFP_VPVS:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPVS_B` | LFP_VPVS_B:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPVS_G` | LFP_VPVS_G:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPVS_LOG` | LFP_VPVS_LOG:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPVS_O` | LFP_VPVS_O:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPVS_V` | LFP_VPVS_V:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
| `LFP_VPW` | LFP_VPW:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VP_B` | LFP_VP_B:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VP_G` | LFP_VP_G:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VP_LOG` | LFP_VP_LOG:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VP_O` | LFP_VP_O:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VP_V` | LFP_VP_V:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VQRTZC` | LFP_VQRTZC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VQRTZWC` | LFP_VQRTZWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VS` | LFP_VS:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VSHDRYC` | LFP_VSHDRYC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VSHDRYWC` | LFP_VSHDRYWC:GeologLFP:rC:NONE:v1 | v/v_decimal | 1 |  |
| `LFP_VSHGR` | LFP_VSHGR:GeologLFP:rC:NONE:v1 | UNKNOWN, v/v_d | 1 |  |
| `LFP_VS_B` | LFP_VS_B:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VS_G` | LFP_VS_G:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VS_GC` | LFP_VS_GC:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VS_LOG` | LFP_VS_LOG:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VS_O` | LFP_VS_O:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_VS_V` | LFP_VS_V:GeologLFP:rC:NONE:v1 | m/s | 1 |  |
| `LFP_WATER` | LFP_WATER:GeologLFP:rC:NONE:v1 | unitless | 1 |  |
### Family `UED` — 36 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `U-ED1` | External Diameter in USI mode | in | 3 |  |
| `U-ED10` | External Diameter in USI mode | in | 3 |  |
| `U-ED11` | External Diameter in USI mode | in | 3 |  |
| `U-ED12` | External Diameter in USI mode | in | 3 |  |
| `U-ED13` | External Diameter in USI mode | in | 3 |  |
| `U-ED14` | External Diameter in USI mode | in | 3 |  |
| `U-ED15` | External Diameter in USI mode | in | 3 |  |
| `U-ED16` | External Diameter in USI mode | in | 3 |  |
| `U-ED17` | External Diameter in USI mode | in | 3 |  |
| `U-ED18` | External Diameter in USI mode | in | 3 |  |
| `U-ED2` | External Diameter in USI mode | in | 3 |  |
| `U-ED3` | External Diameter in USI mode | in | 3 |  |
| `U-ED4` | External Diameter in USI mode | in | 3 |  |
| `U-ED5` | External Diameter in USI mode | in | 3 |  |
| `U-ED6` | External Diameter in USI mode | in | 3 |  |
| `U-ED7` | External Diameter in USI mode | in | 3 |  |
| `U-ED8` | External Diameter in USI mode | in | 3 |  |
| `U-ED9` | External Diameter in USI mode | in | 3 |  |
| `U-ED19` | External Diameter in USI mode | in | 1 |  |
| `U-ED20` | External Diameter in USI mode | in | 1 |  |
| `U-ED21` | External Diameter in USI mode | in | 1 |  |
| `U-ED22` | External Diameter in USI mode | in | 1 |  |
| `U-ED23` | External Diameter in USI mode | in | 1 |  |
| `U-ED24` | External Diameter in USI mode | in | 1 |  |
| `U-ED25` | External Diameter in USI mode | in | 1 |  |
| `U-ED26` | External Diameter in USI mode | in | 1 |  |
| `U-ED27` | External Diameter in USI mode | in | 1 |  |
| `U-ED28` | External Diameter in USI mode | in | 1 |  |
| `U-ED29` | External Diameter in USI mode | in | 1 |  |
| `U-ED30` | External Diameter in USI mode | in | 1 |  |
| `U-ED31` | External Diameter in USI mode | in | 1 |  |
| `U-ED32` | External Diameter in USI mode | in | 1 |  |
| `U-ED33` | External Diameter in USI mode | in | 1 |  |
| `U-ED34` | External Diameter in USI mode | in | 1 |  |
| `U-ED35` | External Diameter in USI mode | in | 1 |  |
| `U-ED36` | External Diameter in USI mode | in | 1 |  |
### Family `UID` — 36 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `U-ID1` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID10` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID11` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID12` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID13` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID14` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID15` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID16` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID17` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID18` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID2` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID3` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID4` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID5` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID6` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID7` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID8` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID9` | Internal Diameter in USI mode | in | 3 |  |
| `U-ID19` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID20` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID21` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID22` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID23` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID24` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID25` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID26` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID27` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID28` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID29` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID30` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID31` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID32` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID33` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID34` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID35` | Internal Diameter in USI mode | in | 1 |  |
| `U-ID36` | Internal Diameter in USI mode | in | 1 |  |
### Family `APRAM` — 16 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `APRA01M` |  |  | 3 |  |
| `APRA02M` |  |  | 3 |  |
| `APRA03M` |  |  | 3 |  |
| `APRA04M` |  |  | 3 |  |
| `APRA05M` |  |  | 3 |  |
| `APRA06M` |  |  | 3 |  |
| `APRA07M` |  |  | 3 |  |
| `APRA08M` |  |  | 3 |  |
| `APRA09M` |  |  | 3 |  |
| `APRA10M` |  |  | 3 |  |
| `APRA11M` |  |  | 3 |  |
| `APRA12M` |  |  | 3 |  |
| `APRA13M` |  |  | 3 |  |
| `APRA14M` |  |  | 3 |  |
| `APRA15M` |  |  | 3 |  |
| `APRA16M` |  |  | 3 |  |
### Family `NBGRCS` — 16 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `NBGRCS01` |  | gAPI | 1 |  |
| `NBGRCS02` |  | gAPI | 1 |  |
| `NBGRCS03` |  | gAPI | 1 |  |
| `NBGRCS04` |  | gAPI | 1 |  |
| `NBGRCS05` |  | gAPI | 1 |  |
| `NBGRCS06` |  | gAPI | 1 |  |
| `NBGRCS07` |  | gAPI | 1 |  |
| `NBGRCS08` |  | gAPI | 1 |  |
| `NBGRCS09` |  | gAPI | 1 |  |
| `NBGRCS10` |  | gAPI | 1 |  |
| `NBGRCS11` |  | gAPI | 1 |  |
| `NBGRCS12` |  | gAPI | 1 |  |
| `NBGRCS13` |  | gAPI | 1 |  |
| `NBGRCS14` |  | gAPI | 1 |  |
| `NBGRCS15` |  | gAPI | 1 |  |
| `NBGRCS16` |  | gAPI | 1 |  |
### Family `SATIC` — 14 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SAT201IC_BHOF` |  |  | 4 |  |
| `SAT201IC_BVW` |  |  | 4 |  |
| `SAT201IC_FCOR` |  |  | 4 |  |
| `SAT201IC_NCOR` |  |  | 4 |  |
| `SAT201IC_SW` |  |  | 4 |  |
| `SAT201IC_CRRA` | Near-Far Count Rate Ratio |  | 3 |  |
| `SAT201IC_FBEF` | (RST-D)                 (6in)                   Far Effectiv | UA | 3 |  |
| `SAT201IC_SO` | Oil Saturation | V/V | 3 |  |
| `SAT202IC_BHOF` |  |  | 1 |  |
| `SAT202IC_BVW` |  |  | 1 |  |
| `SAT202IC_FCOR` |  |  | 1 |  |
| `SAT202IC_NCOR` |  |  | 1 |  |
| `SAT202IC_SO` | Oil Saturation | V/V | 1 |  |
| `SAT202IC_SW` |  |  | 1 |  |
### Family `SATSI` — 14 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SAT201SI_IRAT` | (RST-D)                 (6in)                   Inelastic Ra |  | 4 |  |
| `SAT201SI_RSCF` | (RST-D)                 (6in)                   Far Detector |  | 4 |  |
| `SAT201SI_RSCN` | (RST-D)                 (6in)                   Near Detecto |  | 4 |  |
| `SAT201SI_CIRF` | (RST-D)                 (6in)                   Capture to I |  | 2 |  |
| `SAT201SI_CIRN` | (RST-D)                 (6in)                   Capture to I |  | 2 |  |
| `SAT201SI_SIGM` | (RST-D)                 (6in)                   Formation Si | CU | 2 |  |
| `SAT201SI_SIGR` | Formation Sigma (Neutron Capture Cross Section) | CU | 2 |  |
| `SAT202SI_CIRF` | (RST-D)                 (6in)                   Capture to I |  | 1 |  |
| `SAT202SI_CIRN` | (RST-D)                 (6in)                   Capture to I |  | 1 |  |
| `SAT202SI_DSIG21` | SIGM_1 -RSTD_0912_OW.SAT201SI_SIGR_1 |  | 1 |  |
| `SAT202SI_IRAT` | (RST-D)                 (6in)                   Inelastic Ra |  | 1 |  |
| `SAT202SI_RSCF` | (RST-D)                 (6in)                   Far Detector |  | 1 |  |
| `SAT202SI_RSCN` | (RST-D)                 (6in)                   Near Detecto |  | 1 |  |
| `SAT202SI_SIGM` | (RST-D)                 (6in)                   Formation Si | CU | 1 |  |
### Family `PRES` — 7 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `PRES_MOBL` | PRES_MOBL:PRESSURE:rC:LW00:v1 | MD/CP, mD/cP | 6 |  |
| `PRES_QUAL` | PRES_QUAL:PRESSURE:rC:LW00:v1 | UNITLESS, unit | 6 |  |
| `PRES_TST_NO` | PRES_TST_NO:PRESSURE:rC:0001:v1 | UNITLESS, unit | 6 |  |
| `PRES_MOBL_TIMELAPSE` | PRES_MOBL_TIMELAPSE:PRESSURE:rC:NONE:v1 | mD/cP | 1 |  |
| `PRES_QUAL_TIMELAPSE` | PRES_QUAL_TIMELAPSE:PRESSURE:rC:NONE:v1 | unitless | 1 |  |
| `PRES_TEMP_TIMELAPSE` | PRES_TEMP_TIMELAPSE:PRESSURE:rC:NONE:v1 | UNKNOWN | 1 |  |
| `PRES_TST_NO_TIMELAPSE` | PRES_TST_NO_TIMELAPSE:PRESSURE:rC:NONE:v1 | unitless | 1 |  |
### Family `SYNT` — 7 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SYNT_RW_ZPH_20HZ` | SYNTHETIC SEISMOGRAM. RICKER 20 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_30HZ` | SYNTHETIC SEISMOGRAM. RICKER 30 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_40HZ` | SYNTHETIC SEISMOGRAM. RICKER 40 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_50HZ` | SYNTHETIC SEISMOGRAM. RICKER 50 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_60HZ` | SYNTHETIC SEISMOGRAM. RICKER 60 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_70HZ` | SYNTHETIC SEISMOGRAM. RICKER 70 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
| `SYNT_RW_ZPH_80HZ` | SYNTHETIC SEISMOGRAM. RICKER 80 HZ. ZERO PHASE. POLARITY: +V |  | 1 |  |
### Family `SYNTM` — 7 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SYNT-M_RW_ZPH_20HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 20 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_30HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 30 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_40HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 40 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_50HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 50 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_60HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 60 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_70HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 70 HZ. ZERO PHA |  | 1 |  |
| `SYNT-M_RW_ZPH_80HZ` | SYNTHETIC SEISMOGRAM. MULTIPLES ONLY. RICKER 80 HZ. ZERO PHA |  | 1 |  |
### Family `SYNTPM` — 7 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SYNT-PM_RW_ZPH_20HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 20 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_30HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 30 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_40HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 40 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_50HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 50 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_60HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 60 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_70HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 70 HZ. ZER |  | 1 |  |
| `SYNT-PM_RW_ZPH_80HZ` | SYNTHETIC SEISMOGRAM. PRIMARIES+MULTIPLES. RICKER 80 HZ. ZER |  | 1 |  |
### Family `CORCMB` — 4 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `CORCMB11` | 11 kHZ DTC Correlogram |  | 6 |  |
| `CORCMBQ4` |  |  | 5 |  |
| `CORCMBQ8` |  |  | 5 |  |
| `CORCMBM4` | 4 kHz DTC Correlogram |  | 2 |  |
### Family `TRWAVF` — 4 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `TRWAVF11` | 11 kHz compressional filtered Waveform |  | 6 |  |
| `TRWAVFQ4` |  |  | 5 |  |
| `TRWAVFM4` | 4 khz Compressional filtered waveform |  | 2 |  |
| `TRWAVFQ8` |  |  | 2 |  |
### Family `VSPCS` — 4 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `VSPCS_40` | 2 6(18) - 40(72) HZ(DB/OCT) CORRIDOR STACK FROM VSP, ZPH NPO |  | 1 |  |
| `VSPCS_50` | 3 6(18) - 50(72) HZ(DB/OCT) CORRIDOR STACK FROM VSP, ZPH NPO |  | 1 |  |
| `VSPCS_60` | 4 6(18) - 60(72) HZ(DB/OCT) CORRIDOR STACK FROM VSP, ZPH NPO |  | 1 |  |
| `VSPCS_70` | 5 6(18) - 70(72) HZ(DB/OCT) CORRIDOR STACK FROM VSP, ZPH NPO |  | 1 |  |
### Family `BPHI` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `BPHI_LIM` | BEST PHI LIMESTONE POROSITY | PU | 1 |  |
| `BPHI_MATR` | MATRIX ADJUSTED NEUTRON POROSITY | CFCF | 1 |  |
### Family `KLOGH` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `KLOGH` | 10**(2+8*PHIF-9*VSH) | MD, mD | 20 |  |
| `KLOGH_NEW` | KLOGH_new:EXTERNAL:rC:NONE:v1 | UNKNOWN | 8 |  |
### Family `MRPQNB` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `MRPQ1NBP_ALT_DL` | MRPQ 1 Quartz Gauge Nb_Prime Signal Component (Alt) |  | 1 |  |
| `MRPQ1NB_ALT_DL` | MRPQ 1 Quartz Gauge Nb Signal Component (Alt) |  | 1 |  |
### Family `MRPQNC` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `MRPQ1NCP_ALT_DL` | MRPQ 1 Quartz Gauge Nc_Prime Signal Component (Alt) |  | 1 |  |
| `MRPQ1NC_ALT_DL` | MRPQ 1 Quartz Gauge Nc Signal Component (Alt) |  | 1 |  |
### Family `MRPSNB` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `MRPS1NBP_ALT_DL` | MRPS 1 Quartz Gauge Nb_Prime Signal Component (Alt) |  | 1 |  |
| `MRPS1NB_ALT_DL` | MRPS 1 Quartz Gauge Nb Signal Component (Alt) |  | 1 |  |
### Family `MRPSNC` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `MRPS1NCP_ALT_DL` | MRPS 1 Quartz Gauge Nc_Prime Signal Component (Alt) |  | 1 |  |
| `MRPS1NC_ALT_DL` | MRPS 1 Quartz Gauge Nc Signal Component (Alt) |  | 1 |  |
### Family `SATICB` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SAT201IC-BHOF` | IC mode, Estimated Borehole Oil Fraction | NONE | 1 |  |
| `SAT201IC-BVW` | IC mode, Estimated Bulk Volume of Water; 'sat201IC-SW'*'PHIF | V/V | 1 |  |
### Family `SATICF` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `SAT201IC-FBEF` | IC mode, RST Far Effective Beam Current | UA | 1 |  |
| `SAT201IC-FCOR` | IC mode, RST Far Carbon/Oxygen Ratio | NONE | 1 |  |
### Family `TRGNIM` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `TRGNIMH` |  |  | 6 |  |
| `TRGNIML` |  |  | 3 |  |
### Family `TRGNIQ` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `TRGNIQH` |  |  | 5 |  |
| `TRGNIQL` |  |  | 5 |  |
### Family `TRWVI` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `TRWVI11` |  |  | 6 |  |
| `TRWVI12` |  |  | 1 |  |
### Family `TRWVIQ` — 2 mnemonics

| Mnemonic | Description | Unit | Wells | Decision |
|---|---|---|---|---|
| `TRWVIQ4` |  |  | 5 |  |
| `TRWVIQ8` |  |  | 5 |  |