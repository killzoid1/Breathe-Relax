# BreathForge: лист фраз и контракт аудиофайлов

Голосовых файлов: **199**, из них в минимальном наборе **33**.

## 1. Style Tags и настройки голоса

```
calm, warm, grounding, unhurried, soft, steady, gentle, clear diction, consistent volume, not whispering, not theatrical
```

Выберите один голос и один пресет и не меняйте их. Генерируйте файлы по возможности за один подход, а Style Tags вставляйте каждый раз без изменений. Первый удачный якорь сохраните как эталон и сверяйте с ним тембр и громкость. Для коротких команд и чисел при необходимости добавьте `brisk, short, falling intonation`.

## 2. Как читать условия

- `required`: звучит всегда; из вариантов с одинаковым `meaning` программа берёт один.
- `random`: необязательная.
- `if:…`: звучит при выполнении условия. Части соединяются словом `and`, операторы `=`, `!=`, `>`, `>=`.
- При `rounds=1` единственный раунд считается последним.

Момент воспроизведения задаёт `meaning`: `left_10` звучит, когда осталось 10 циклов, `left_30s` за 30 секунд до конца задержки. Числа `num_05`…`num_01` используются перед вдохом, `num_03`…`num_01` перед выдохом.

Длительности в таблицах оценочные. Проверьте их после генерации. Лимиты: якорь до 1,2 с, число отсчёта до 0,8 с, подсказка во время дыхания до 4 с. Приоритет при совпадении: safety, counts, anchors, остальное.

## 3. Фразы

### Приветствие и настрой (11)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/intro/intro__intro__welcome__v01.wav` | Welcome. This time is just for you. | `required` | 3.8 |
| `voice/intro/intro__intro__welcome__v02.wav` | Hello, and welcome to your breathing practice. | `required` | 3.8 |
| `voice/intro/intro__intro__welcome__v03.wav` | Welcome back to your breath. | `required` | 2.7 |
| `voice/intro/intro__intro__settle__v01.wav` | Find a position that feels easy and supported. | `random` | 4.0 |
| `voice/intro/intro__intro__settle__v02.wav` | Let your body settle and feel the ground beneath you. | `random` | 4.8 |
| `voice/intro/intro__intro__settle__v03.wav` | Close your eyes, if that feels comfortable. | `random` | 3.8 |
| `voice/intro/intro__intro__arrive__v01.wav` | There is nowhere else you need to be. | `random` | 4.0 |
| `voice/intro/intro__intro__arrive__v02.wav` | Take a moment to arrive. | `random` | 2.7 |
| `voice/intro/intro__intro__own_pace__v01.wav` | Follow my voice, and keep your own pace. | `random` | 4.3 |
| `voice/intro/intro__intro__ready__v01.wav` | Are you ready? Let us begin. | `required` | 3.1 |
| `voice/intro/intro__intro__ready__v02.wav` | When you are ready, we will start. | `required` | 3.8 |

### Безопасность (4)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/safety/intro__safety__position__v01.wav` | Practise only sitting or lying down, in a safe place. | `required` | 5.1 |
| `voice/safety/intro__safety__water__v01.wav` | Never practise in or near water, while driving, or standing. | `required` | 5.4 |
| `voice/safety/intro__safety__no_force__v01.wav` | Never force the hold. Breathe in as soon as you want to. | `required` | 5.9 |
| `voice/safety/intro__safety__stop__v01.wav` | If you feel pain or feel unwell, stop and breathe normally. | `required` | 5.5 |

### Якоря вдоха и выдоха (8)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/anchors/breath__anchors__in__v01.wav` | In. | `required` | 0.6 |
| `voice/anchors/breath__anchors__in__v02.wav` | Breathe in. | `required` | 0.9 |
| `voice/anchors/breath__anchors__in__v03.wav` | Inhale. | `required` | 0.9 |
| `voice/anchors/breath__anchors__in__v04.wav` | Fully in. | `required` | 1.0 |
| `voice/anchors/breath__anchors__out__v01.wav` | Out. | `required` | 0.6 |
| `voice/anchors/breath__anchors__out__v02.wav` | Breathe out. | `required` | 0.9 |
| `voice/anchors/breath__anchors__out__v03.wav` | Exhale. | `required` | 0.9 |
| `voice/anchors/breath__anchors__out__v04.wav` | Let go. | `required` | 0.9 |

### Подсказки во время дыхания (34)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/cues/breath__cues__belly__v01.wav` | Breathe down into your belly. | `random` | 2.7 |
| `voice/cues/breath__cues__belly__v02.wav` | Let your belly rise first. | `random` | 2.7 |
| `voice/cues/breath__cues__belly__v03.wav` | Soft belly, open and wide. | `random` | 3.0 |
| `voice/cues/breath__cues__belly__v04.wav` | Fill from the bottom up. | `random` | 2.7 |
| `voice/cues/breath__cues__chest__v01.wav` | Now let the chest open. | `random` | 2.7 |
| `voice/cues/breath__cues__chest__v02.wav` | Belly, then chest, then release. | `random` | 3.3 |
| `voice/cues/breath__cues__chest__v03.wav` | Feel your ribs widen. | `random` | 2.3 |
| `voice/cues/breath__cues__chest__v04.wav` | Let your chest be light. | `random` | 2.7 |
| `voice/cues/breath__cues__circular__v01.wav` | Keep the breath moving in a circle. | `random` | 3.5 |
| `voice/cues/breath__cues__circular__v02.wav` | No pause between in and out. | `random` | 3.1 |
| `voice/cues/breath__cues__circular__v03.wav` | One breath flows into the next. | `random` | 3.1 |
| `voice/cues/breath__cues__circular__v04.wav` | Smooth and continuous. | `random` | 1.9 |
| `voice/cues/breath__cues__wave__v01.wav` | Breathe like a wave. | `random` | 2.3 |
| `voice/cues/breath__cues__wave__v02.wav` | Rising, and falling. | `random` | 2.2 |
| `voice/cues/breath__cues__wave__v03.wav` | Let each wave roll through you. | `random` | 3.1 |
| `voice/cues/breath__cues__wave__v04.wav` | The tide comes in, and goes out. | `random` | 3.8 |
| `voice/cues/breath__cues__release__v01.wav` | No need to push the air out. | `random` | 3.5 |
| `voice/cues/breath__cues__release__v02.wav` | Let the exhale simply fall. | `random` | 2.7 |
| `voice/cues/breath__cues__release__v03.wav` | In with calm, out with tension. | `random` | 3.4 |
| `voice/cues/breath__cues__fingers__v01.wav` | Soften your fingers. | `random` | 1.9 |
| `voice/cues/breath__cues__fingers__v02.wav` | Let your hands rest, open and easy. | `random` | 3.8 |
| `voice/cues/breath__cues__feet__v01.wav` | Relax your toes. | `random` | 1.9 |
| `voice/cues/breath__cues__feet__v02.wav` | Let your feet grow heavy. | `random` | 2.7 |
| `voice/cues/breath__cues__face__v01.wav` | Unclench your jaw. | `random` | 1.9 |
| `voice/cues/breath__cues__face__v02.wav` | Smooth your forehead. | `random` | 1.9 |
| `voice/cues/breath__cues__shoulders__v01.wav` | Let your shoulders drop. | `random` | 2.3 |
| `voice/cues/breath__cues__shoulders__v02.wav` | Keep your neck soft. | `random` | 2.3 |
| `voice/cues/breath__cues__sensations__v01.wav` | Notice what you feel, without judging it. | `random` | 3.8 |
| `voice/cues/breath__cues__sensations__v02.wav` | Notice any warmth or tingling. | `random` | 2.7 |
| `voice/cues/breath__cues__sensations__v03.wav` | Just watch the sensations come and go. | `random` | 3.5 |
| `voice/cues/breath__cues__focus__v01.wav` | Stay with the breath. | `random` | 2.3 |
| `voice/cues/breath__cues__focus__v02.wav` | If your mind wanders, gently come back. | `random` | 3.8 |
| `voice/cues/breath__cues__comfort__v01.wav` | Go at a pace that feels comfortable. | `random` | 3.5 |
| `voice/cues/breath__cues__comfort__v02.wav` | If you feel unwell, stop and breathe normally. | `random` | 4.0 |

### Счётчики (73)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/counts/breath__counts__left_10__v01.wav` | Ten more. | `if:cycles>10` | 1.4 |
| `voice/counts/breath__counts__left_10__v02.wav` | Ten to go. | `if:cycles>10` | 1.9 |
| `voice/counts/breath__counts__left_10__v03.wav` | Ten more before the hold. | `if:cycles>10` | 1.8 |
| `voice/counts/breath__counts__left_10__v04.wav` | Ten breaths left. | `if:cycles>10` | 1.6 |
| `voice/counts/breath__counts__left_10__v05.wav` | Ten more breaths to go. | `if:cycles>10` | 1.6 |
| `voice/counts/breath__counts__left_10__v06.wav` | Just ten breaths remaining. | `if:cycles>10` | 2.1 |
| `voice/counts/breath__counts__left_5__v01.wav` | Five more. | `if:cycles>5` | 1.4 |
| `voice/counts/breath__counts__left_5__v02.wav` | Five to go. | `if:cycles>5` | 1.9 |
| `voice/counts/breath__counts__left_5__v03.wav` | Last five breaths. Let's give it all we got. | `if:cycles>5` | 3.9 |
| `voice/counts/breath__counts__left_5__v04.wav` | Five breaths left. | `if:cycles>5` | 1.6 |
| `voice/counts/breath__counts__left_5__v05.wav` | Five more breaths to go. | `if:cycles>5` | 1.7 |
| `voice/counts/breath__counts__left_5__v06.wav` | Final five breaths. | `if:cycles>5` | 1.8 |
| `voice/counts/breath__counts__left_1__v01.wav` | Last one. | `if:cycles>1` | 1.4 |
| `voice/counts/breath__counts__left_1__v02.wav` | Final breath. | `if:cycles>1` | 1.4 |
| `voice/counts/breath__counts__left_1__v03.wav` | Final breath in. | `if:cycles>1` | 1.5 |
| `voice/counts/any__counts__round_01__v01.wav` | Round one. | `if:round=1 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_02__v01.wav` | Round two. | `if:round=2 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_03__v01.wav` | Round three. | `if:round=3 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_04__v01.wav` | Round four. | `if:round=4 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_05__v01.wav` | Round five. | `if:round=5 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_06__v01.wav` | Round six. | `if:round=6 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_07__v01.wav` | Round seven. | `if:round=7 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_08__v01.wav` | Round eight. | `if:round=8 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_09__v01.wav` | Round nine. | `if:round=9 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_10__v01.wav` | Round ten. | `if:round=10 and round!=last` | 1.2 |
| `voice/counts/any__counts__round_next__v01.wav` | Next round. | `if:round>10 and round!=last` | 1.1 |
| `voice/counts/any__counts__round_final__v01.wav` | Final round. | `if:round=last` | 1.2 |
| `voice/counts/recovery__counts__num_01__v01.wav` | One. | `required` | 0.8 |
| `voice/counts/recovery__counts__num_02__v01.wav` | Two. | `required` | 0.8 |
| `voice/counts/recovery__counts__num_03__v01.wav` | Three. | `required` | 0.8 |
| `voice/counts/recovery__counts__num_04__v01.wav` | Four. | `required` | 0.8 |
| `voice/counts/recovery__counts__num_05__v01.wav` | Five. | `required` | 0.8 |
| `voice/counts/retention__counts__hold_15s__v01.wav` | Fifteen second breath hold from now on. | `if:retention_mode=timer and retention=15` | 3.2 |
| `voice/counts/retention__counts__hold_20s__v01.wav` | Twenty second breath hold from now on. | `if:retention_mode=timer and retention=20` | 3.1 |
| `voice/counts/retention__counts__hold_25s__v01.wav` | Twenty-five second breath hold from now on. | `if:retention_mode=timer and retention=25` | 3.6 |
| `voice/counts/retention__counts__hold_30s__v01.wav` | Thirty second breath hold from now on. | `if:retention_mode=timer and retention=30` | 2.4 |
| `voice/counts/retention__counts__hold_40s__v01.wav` | Forty second breath hold from now on. | `if:retention_mode=timer and retention=40` | 3.4 |
| `voice/counts/retention__counts__hold_45s__v01.wav` | Forty-five second breath hold from now on. | `if:retention_mode=timer and retention=45` | 2.6 |
| `voice/counts/retention__counts__hold_50s__v01.wav` | Fifty second breath hold from now on. | `if:retention_mode=timer and retention=50` | 3.3 |
| `voice/counts/retention__counts__hold_60s__v01.wav` | One minute breath hold from now on. | `if:retention_mode=timer and retention=60` | 2.3 |
| `voice/counts/retention__counts__hold_75s__v01.wav` | Seventy-five second breath hold from now on. | `if:retention_mode=timer and retention=75` | 3.6 |
| `voice/counts/retention__counts__hold_90s__v01.wav` | One and a half minute breath hold from now on. | `if:retention_mode=timer and retention=90` | 2.6 |
| `voice/counts/retention__counts__hold_120s__v01.wav` | Two minute breath hold from now on. | `if:retention_mode=timer and retention=120` | 2.1 |
| `voice/counts/retention__counts__hold_150s__v01.wav` | Two and a half minute breath hold from now on. | `if:retention_mode=timer and retention=150` | 3.4 |
| `voice/counts/retention__counts__hold_180s__v01.wav` | Three minute breath hold from now on. | `if:retention_mode=timer and retention=180` | 3.2 |
| `voice/counts/retention__counts__left_60s__v01.wav` | One minute left. | `if:retention_mode=timer and retention>=90` | 1.5 |
| `voice/counts/retention__counts__left_60s__v02.wav` | One minute to go. | `if:retention_mode=timer and retention>=90` | 1.3 |
| `voice/counts/retention__counts__left_60s__v03.wav` | Sixty seconds remaining. | `if:retention_mode=timer and retention>=90` | 1.9 |
| `voice/counts/retention__counts__left_50s__v01.wav` | Fifty seconds left. | `if:retention_mode=timer and retention>=100` | 1.9 |
| `voice/counts/retention__counts__left_50s__v02.wav` | Fifty seconds to go. | `if:retention_mode=timer and retention>=100` | 1.8 |
| `voice/counts/retention__counts__left_45s__v01.wav` | Forty-five seconds left. | `if:retention_mode=timer and retention>=90` | 1.9 |
| `voice/counts/retention__counts__left_45s__v02.wav` | Forty-five seconds to go. | `if:retention_mode=timer and retention>=90` | 2.0 |
| `voice/counts/retention__counts__left_40s__v01.wav` | Forty seconds left. | `if:retention_mode=timer and retention>=80` | 1.6 |
| `voice/counts/retention__counts__left_40s__v02.wav` | Forty seconds to go. | `if:retention_mode=timer and retention>=80` | 1.6 |
| `voice/counts/retention__counts__left_35s__v01.wav` | Thirty-five seconds left. | `if:retention_mode=timer and retention>=70` | 1.9 |
| `voice/counts/retention__counts__left_35s__v02.wav` | Thirty-five seconds to go. | `if:retention_mode=timer and retention>=70` | 1.9 |
| `voice/counts/retention__counts__left_30s__v01.wav` | Thirty seconds left. | `if:retention_mode=timer and retention>=60` | 1.8 |
| `voice/counts/retention__counts__left_30s__v02.wav` | Thirty seconds to go. | `if:retention_mode=timer and retention>=60` | 1.6 |
| `voice/counts/retention__counts__left_30s__v03.wav` | Just thirty seconds left. | `if:retention_mode=timer and retention>=60` | 2.0 |
| `voice/counts/retention__counts__left_30s__v04.wav` | Half a minute left. | `if:retention_mode=timer and retention>=60` | 1.5 |
| `voice/counts/retention__counts__left_25s__v01.wav` | Twenty-five seconds left. | `if:retention_mode=timer and retention>=50` | 1.8 |
| `voice/counts/retention__counts__left_25s__v02.wav` | Twenty-five seconds to go. | `if:retention_mode=timer and retention>=50` | 1.9 |
| `voice/counts/retention__counts__left_20s__v01.wav` | Twenty seconds left. | `if:retention_mode=timer and retention>=40` | 1.7 |
| `voice/counts/retention__counts__left_20s__v02.wav` | Twenty seconds to go. | `if:retention_mode=timer and retention>=40` | 1.7 |
| `voice/counts/retention__counts__left_20s__v03.wav` | Just twenty seconds left. | `if:retention_mode=timer and retention>=40` | 2.0 |
| `voice/counts/retention__counts__left_15s__v01.wav` | Fifteen seconds left. | `if:retention_mode=timer and retention>=30` | 1.8 |
| `voice/counts/retention__counts__left_15s__v02.wav` | Fifteen seconds to go. | `if:retention_mode=timer and retention>=30` | 1.8 |
| `voice/counts/retention__counts__left_15s__v03.wav` | Almost there, fifteen seconds left. | `if:retention_mode=timer and retention>=30` | 2.9 |
| `voice/counts/retention__counts__left_10s__v01.wav` | Ten seconds left. | `if:retention_mode=timer and retention>=20` | 1.6 |
| `voice/counts/retention__counts__left_10s__v02.wav` | Ten seconds to go. | `if:retention_mode=timer and retention>=20` | 1.5 |
| `voice/counts/retention__counts__left_10s__v03.wav` | Only ten seconds left. | `if:retention_mode=timer and retention>=20` | 2.1 |
| `voice/counts/retention__counts__left_10s__v04.wav` | Just ten seconds more. | `if:retention_mode=timer and retention>=20` | 1.8 |
| `voice/counts/retention__counts__almost__v01.wav` | You are almost there. | `if:retention_mode=timer and retention>=30` | 1.7 |

### Переходы (13)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/transitions/intro__transitions__start_breathing__v01.wav` | Let us start breathing. | `required` | 2.3 |
| `voice/transitions/breath__transitions__to_hold__v01.wav` | Breathe out, let it go, and pause. | `required` | 4.1 |
| `voice/transitions/breath__transitions__to_hold__v02.wav` | Let this breath out, and rest there. | `required` | 3.8 |
| `voice/transitions/breath__transitions__to_hold__v03.wav` | Last one. Fully in, and a very slow, smooth exhale into the hold. | `required` | 7.6 |
| `voice/transitions/retention__transitions__to_recovery__v01.wav` | Get ready to breathe in. | `required` | 2.7 |
| `voice/transitions/retention__transitions__to_recovery__v02.wav` | Now, prepare for a deep breath in. | `required` | 3.8 |
| `voice/transitions/retention__transitions__to_recovery__v03.wav` | Recovery breath in. | `required` | 1.6 |
| `voice/transitions/recovery__transitions__to_next__v01.wav` | Return to your breathing rhythm. | `if:round!=last` | 2.7 |
| `voice/transitions/recovery__transitions__to_next__v02.wav` | We will begin again. | `if:round!=last` | 2.3 |
| `voice/transitions/recovery__transitions__to_next__v03.wav` | Ready for another round. | `if:round!=last` | 2.3 |
| `voice/transitions/recovery__transitions__to_outro__v01.wav` | That was your final round. | `if:round=last` | 2.7 |
| `voice/transitions/recovery__transitions__to_outro__v02.wav` | The active breathing is complete. | `if:round=last` | 2.7 |
| `voice/transitions/recovery__transitions__to_outro__v03.wav` | Now we can simply rest. | `if:round=last` | 2.7 |

### Задержка (30)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/retention/retention__retention__start__v01.wav` | Rest here, with empty lungs. | `required` | 3.0 |
| `voice/retention/retention__retention__start__v02.wav` | Stay relaxed, and simply pause. | `required` | 3.0 |
| `voice/retention/retention__retention__encourage__v01.wav` | You're doing fantastic. | `random` | 1.9 |
| `voice/retention/retention__retention__manual__v01.wav` | Breathe in whenever you are ready. | `if:retention_mode=manual` | 3.1 |
| `voice/retention/retention__retention__manual__v02.wav` | Take your next breath whenever you wish. | `if:retention_mode=manual` | 3.5 |
| `voice/retention/retention__retention__permission__v01.wav` | Breathe in as soon as you need to. | `random` | 4.0 |
| `voice/retention/retention__retention__permission__v02.wav` | Your comfort comes first. | `random` | 2.3 |
| `voice/retention/retention__retention__relax__v01.wav` | Let your whole body be still. | `random` | 3.1 |
| `voice/retention/retention__retention__relax__v02.wav` | There is nothing to do right now. | `random` | 3.5 |
| `voice/retention/retention__retention__relax__v03.wav` | Let the effort fade away. | `random` | 2.7 |
| `voice/retention/retention__retention__relax__v04.wav` | Sink a little deeper into rest. | `random` | 3.1 |
| `voice/retention/retention__retention__relax__v05.wav` | Let your muscles soften. | `random` | 2.3 |
| `voice/retention/retention__retention__warmth__v01.wav` | Notice any warmth in your hands. | `random` | 3.1 |
| `voice/retention/retention__retention__warmth__v02.wav` | Perhaps your feet feel warm. | `random` | 2.7 |
| `voice/retention/retention__retention__warmth__v03.wav` | Feel the temperature of your skin. | `random` | 3.1 |
| `voice/retention/retention__retention__pulse__v01.wav` | Be aware of your heartbeat. | `random` | 2.7 |
| `voice/retention/retention__retention__pulse__v02.wav` | Can you sense your pulse? | `random` | 2.4 |
| `voice/retention/retention__retention__pulse__v03.wav` | Listen quietly to your body. | `random` | 2.7 |
| `voice/retention/retention__retention__scan__v01.wav` | Bring your attention to the top of your head. | `random` | 4.4 |
| `voice/retention/retention__retention__scan__v02.wav` | Relax the muscles around your eyes. | `random` | 3.1 |
| `voice/retention/retention__retention__scan__v03.wav` | Let your shoulders melt downward. | `random` | 2.7 |
| `voice/retention/retention__retention__scan__v04.wav` | Feel your arms resting, all the way to your fingertips. | `random` | 5.1 |
| `voice/retention/retention__retention__scan__v05.wav` | Notice your back, held and supported. | `random` | 3.4 |
| `voice/retention/retention__retention__scan__v06.wav` | Let your belly be completely soft. | `random` | 3.1 |
| `voice/retention/retention__retention__scan__v07.wav` | Let that ease travel down to your toes. | `random` | 4.0 |
| `voice/retention/retention__retention__presence__v01.wav` | Just be here, in the quiet. | `random` | 3.4 |
| `voice/retention/retention__retention__presence__v02.wav` | Thoughts may pass. Let them. | `random` | 3.0 |
| `voice/retention/retention__retention__presence__v03.wav` | Notice the stillness. | `random` | 1.9 |
| `voice/retention/retention__retention__presence__v04.wav` | Observe, without changing anything. | `random` | 2.6 |
| `voice/retention/retention__retention__presence__v05.wav` | This moment is enough. | `random` | 2.3 |

### Восстановительный вдох (15)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/recovery/recovery__recovery__inhale__v01.wav` | Deep breath in. | `required` | 1.9 |
| `voice/recovery/recovery__recovery__inhale__v02.wav` | Breathe all the way in. | `required` | 2.7 |
| `voice/recovery/recovery__recovery__hold__v01.wav` | Hold gently. | `required` | 1.4 |
| `voice/recovery/recovery__recovery__hold__v02.wav` | Keep it here, softly. | `required` | 2.6 |
| `voice/recovery/recovery__recovery__exhale__v01.wav` | And let it go. | `required` | 2.3 |
| `voice/recovery/recovery__recovery__exhale__v02.wav` | Now breathe out, and relax. | `required` | 3.0 |
| `voice/recovery/recovery__recovery__hold_10s__v01.wav` | Hold softly for ten seconds. | `if:recovery=10` | 2.7 |
| `voice/recovery/recovery__recovery__hold_length__v01.wav` | Hold softly for fifteen seconds. | `if:recovery=15` | 2.7 |
| `voice/recovery/recovery__recovery__hold_20s__v01.wav` | Hold softly for twenty seconds. | `if:recovery=20` | 2.7 |
| `voice/recovery/recovery__recovery__hold_30s__v01.wav` | Hold softly for thirty seconds. | `if:recovery=30` | 2.7 |
| `voice/recovery/recovery__recovery__soften__v01.wav` | Relax your face and shoulders. | `random` | 2.7 |
| `voice/recovery/recovery__recovery__soften__v02.wav` | No strain, just ease. | `random` | 2.6 |
| `voice/recovery/recovery__recovery__feel__v01.wav` | Feel your chest full and open. | `random` | 3.1 |
| `voice/recovery/recovery__recovery__feel__v02.wav` | Notice how your body feels now. | `random` | 3.1 |
| `voice/recovery/recovery__recovery__permission__v01.wav` | Let the air out whenever you need to. | `random` | 4.0 |

### Завершение (11)

| Путь и имя файла | Текст | Условие | с |
|---|---|---|---|
| `voice/outro/outro__outro__natural__v01.wav` | Let your breath return to its natural rhythm. | `required` | 4.0 |
| `voice/outro/outro__outro__natural__v02.wav` | Now breathe in your own easy way. | `required` | 3.5 |
| `voice/outro/outro__outro__rest__v01.wav` | Rest for a moment, and notice how you feel. | `random` | 4.7 |
| `voice/outro/outro__outro__rest__v02.wav` | Stay with this quiet a little longer. | `random` | 3.5 |
| `voice/outro/outro__outro__thanks__v01.wav` | Thank yourself for taking this time. | `random` | 3.1 |
| `voice/outro/outro__outro__move__v01.wav` | Gently move your fingers and your toes. | `required` | 3.5 |
| `voice/outro/outro__outro__move__v02.wav` | Begin to wiggle your hands and feet. | `required` | 3.5 |
| `voice/outro/outro__outro__eyes__v01.wav` | When you are ready, open your eyes. | `random` | 3.8 |
| `voice/outro/outro__outro__slowly__v01.wav` | Take your time before getting up. | `random` | 3.1 |
| `voice/outro/outro__outro__goodbye__v01.wav` | Your practice is complete. Be well. | `required` | 3.4 |
| `voice/outro/outro__outro__goodbye__v02.wav` | Thank you for breathing with me. Goodbye. | `required` | 3.8 |

## 4. Папки, которые вы наполняете сами

Громкость везде выравнивается внутри группы, пики не выше −1 dBTP. Уровни ниже ориентировочные; на очень коротких файлах измерение LUFS неточно, поэтому проверяйте и на слух. Тишину в начале обрезать. Используйте только записи, на которые у вас есть права.

| Файлы | Минимум / желательно | Длительность | Формат | Громкость |
|---|---|---|---|---|
| `breath/fast/breath__fast__in__v01.wav`, `…__out__…` | 1 + 1 / 4 + 4 | 1,5 с | WAV, 44,1 или 48 кГц, моно | около −23 LUFS |
| `breath/medium/breath__medium__in__v01.wav`, `…__out__…` | 1 + 1 / 4 + 4 | 2 с | то же | то же |
| `breath/slow/breath__slow__in__v01.wav`, `…__out__…` | 1 + 1 / 4 + 4 | 3 с | то же | то же |
| `breath/recovery/breath__recovery__in__v01.wav`, `…__out__…` | 1 + 1 / 2 + 2 | 3–5 с | то же | то же |
| `ambient/pads/pad__dmin__v01.wav` | 1 / 4 | 30–90 с, бесшовная петля | WAV, 44,1 или 48 кГц, стерео | около −28 LUFS |
| `ambient/instruments/inst__handpan__d3__v01.wav` | 5 нот / 8–12 нот по 2 варианта | 2–6 с, с естественным затуханием | то же | около −24 LUFS |
| `sfx/chimes/chime__retention_start__v01.wav` | 1 / 3 | 3–8 с | то же | около −20 LUFS |
| `sfx/chimes/chime__recovery_start__v01.wav` | 1 / 3 | 2–5 с | то же | то же |
| `sfx/chimes/chime__session_end__v01.wav` | 1 / 3 | 5–10 с | то же | то же |

Начните с ре минора: пэд `dmin`, инструменты `d3`, `f3`, `g3`, `a3`, `c4` (минорная пентатоника), строй A = 440 Гц. Пэды в другой тональности добавляйте вместе с подходящими к ним нотами.

## 5. Чек-лист генерации

- [ ] Сгенерировать фразу с общими Style Tags.
- [ ] Прослушать: текст, тембр, отсутствие лишних звуков.
- [ ] Скачать (оставить формат WAV, в котором файл отдаётся).
- [ ] Переименовать точно по таблице.
- [ ] Положить в указанную папку.
- [ ] Обрезать тишину и проверить длительность и громкость.

## 6. Минимальный набор (MVP)

Рассчитан на настройки по умолчанию: 3 раунда, 30 циклов, темп medium, задержка по таймеру, восстановление 15 с.

**Голос:**

- [ ] `voice/intro/intro__intro__welcome__v01.wav`
- [ ] `voice/intro/intro__intro__ready__v01.wav`
- [ ] `voice/safety/intro__safety__position__v01.wav`
- [ ] `voice/safety/intro__safety__water__v01.wav`
- [ ] `voice/safety/intro__safety__no_force__v01.wav`
- [ ] `voice/safety/intro__safety__stop__v01.wav`
- [ ] `voice/anchors/breath__anchors__in__v01.wav`
- [ ] `voice/anchors/breath__anchors__out__v01.wav`
- [ ] `voice/counts/breath__counts__left_10__v01.wav`
- [ ] `voice/counts/breath__counts__left_5__v01.wav`
- [ ] `voice/counts/breath__counts__left_1__v01.wav`
- [ ] `voice/counts/any__counts__round_01__v01.wav`
- [ ] `voice/counts/any__counts__round_02__v01.wav`
- [ ] `voice/counts/any__counts__round_final__v01.wav`
- [ ] `voice/counts/recovery__counts__num_01__v01.wav`
- [ ] `voice/counts/recovery__counts__num_02__v01.wav`
- [ ] `voice/counts/recovery__counts__num_03__v01.wav`
- [ ] `voice/counts/recovery__counts__num_04__v01.wav`
- [ ] `voice/counts/recovery__counts__num_05__v01.wav`
- [ ] `voice/counts/retention__counts__left_30s__v01.wav`
- [ ] `voice/counts/retention__counts__left_10s__v01.wav`
- [ ] `voice/transitions/intro__transitions__start_breathing__v01.wav`
- [ ] `voice/transitions/breath__transitions__to_hold__v01.wav`
- [ ] `voice/transitions/retention__transitions__to_recovery__v01.wav`
- [ ] `voice/transitions/recovery__transitions__to_next__v01.wav`
- [ ] `voice/transitions/recovery__transitions__to_outro__v01.wav`
- [ ] `voice/retention/retention__retention__start__v01.wav`
- [ ] `voice/recovery/recovery__recovery__inhale__v01.wav`
- [ ] `voice/recovery/recovery__recovery__hold__v01.wav`
- [ ] `voice/recovery/recovery__recovery__exhale__v01.wav`
- [ ] `voice/outro/outro__outro__natural__v01.wav`
- [ ] `voice/outro/outro__outro__move__v01.wav`
- [ ] `voice/outro/outro__outro__goodbye__v01.wav`

**Остальные звуки:**

- [ ] `breath/medium/breath__medium__in__v01.wav`
- [ ] `breath/medium/breath__medium__out__v01.wav`
- [ ] `breath/recovery/breath__recovery__in__v01.wav`
- [ ] `breath/recovery/breath__recovery__out__v01.wav`
- [ ] `ambient/pads/pad__dmin__v01.wav`
- [ ] `sfx/chimes/chime__retention_start__v01.wav`
- [ ] `sfx/chimes/chime__recovery_start__v01.wav`
- [ ] `sfx/chimes/chime__session_end__v01.wav`

Мелодии из инструментов в MVP не входят.

## 7. Экранный дисклеймер

**RU:** Практикуйте только сидя или лёжа в безопасном месте. Никогда не делайте это в воде или рядом с ней, за рулём или стоя. Не практикуйте при беременности, эпилепсии, заболеваниях сердца и сосудов и других серьёзных заболеваниях без разрешения врача. Не задерживайте дыхание через силу. При боли или плохом самочувствии остановитесь и дышите обычно.

**EN:** Practise only while sitting or lying down in a safe place. Never practise in or near water, while driving, or while standing. If you are pregnant, have epilepsy, a heart or blood vessel condition, or any other serious illness, do not practise without your doctor’s approval. Never force a breath hold. If you feel pain or feel unwell, stop and breathe normally.
