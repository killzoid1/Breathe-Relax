# BreathForge: русский лист фраз и контракт аудиофайлов

Голосовых файлов: **199** (полное 1-в-1 соответствие английскому [breathforge_phrase_list.md](breathforge_phrase_list.md)), из них в минимальном наборе **33**.

> **Папка для русской озвучки:** `public/assets/voice_ru/...` (в таблице указаны относительные пути `voice/...` — при нарезке они кладутся в `voice_ru/`).

## 1. Style Tags и настройки голоса

```
спокойный, тёплый, заземляющий, неторопливый, мягкий, ровный, бережный, чёткая дикция, одинаковая громкость, без шёпота, без театральности
```

Для коротких команд и чисел при необходимости добавьте:
```
чётко, коротко, спокойная нисходящая интонация
```

Для английских TTS (ElevenLabs, OpenAI и т.п.):
```
calm, warm, grounding, unhurried, soft, steady, gentle, clear diction, consistent volume, not whispering, not theatrical
```

Выберите один голос и один пресет и не меняйте их. При записи в несколько заходов (по батчам) сверяйте тембр и громкость с первым удачным якорем «Вдох. / Выдох.».

## 2. Как читать условия

- `required`: звучит всегда; из вариантов с одинаковым `meaning` программа берёт один.
- `random`: необязательная.
- `if:…`: звучит при выполнении условия. Части соединяются словом `and`, операторы `=`, `!=`, `>`, `>=`.
- При `rounds=1` единственный раунд считается последним.

Лимиты длительности: якорь до 1,2 с, число отсчёта до 0,8 с, подсказка во время дыхания до 4 с.
При озвучке ориентируйтесь на **естественный, но компактный темп**, чтобы фразы уверенно укладывались в паузы и быстрый темп (`3 с`).

## 3. Фразы

### Приветствие и настрой (11)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/intro/intro__intro__welcome__v01.wav` | Привет. Выдели эти несколько минут только для себя. | `required` | 3.5 |
| `voice/intro/intro__intro__welcome__v02.wav` | Добро пожаловать в практику дыхания. | `required` | 3.5 |
| `voice/intro/intro__intro__welcome__v03.wav` | Оставь все дела и заботы за пределами этого момента. | `required` | 2.6 |
| `voice/intro/intro__intro__settle__v01.wav` | Прими удобное положение, чтобы тебя ничего не отвлекало. | `random` | 3.0 |
| `voice/intro/intro__intro__settle__v02.wav` | Устройся поудобнее — поправь голову, спину, руки. | `random` | 4.0 |
| `voice/intro/intro__intro__settle__v03.wav` | Закрой глаза, если так комфортнее. | `random` | 3.0 |
| `voice/intro/intro__intro__arrive__v01.wav` | Сейчас никуда не нужно спешить. | `random` | 2.8 |
| `voice/intro/intro__intro__arrive__v02.wav` | Сделай выдох и настройся на спокойную волну. | `random` | 2.6 |
| `voice/intro/intro__intro__own_pace__v01.wav` | Слушай голос, но всегда ориентируйся на свои ощущения. | `random` | 3.4 |
| `voice/intro/intro__intro__ready__v01.wav` | Готов? Тогда начинаем. | `required` | 2.2 |
| `voice/intro/intro__intro__ready__v02.wav` | Как только устроишься удобно, мы начнём. | `required` | 2.8 |

### Безопасность (4)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/safety/intro__safety__position__v01.wav` | Практикуй только сидя или лёжа, в безопасном месте. | `required` | 4.2 |
| `voice/safety/intro__safety__water__v01.wav` | Никогда не практикуй в воде, рядом с ней, за рулём или стоя. | `required` | 4.8 |
| `voice/safety/intro__safety__no_force__v01.wav` | Не задерживай дыхание через силу. Вдыхай, как только захочется. | `required` | 5.0 |
| `voice/safety/intro__safety__stop__v01.wav` | Если почувствуешь боль или дискомфорт, остановись и дыши обычно. | `required` | 4.9 |

### Якоря вдоха и выдоха (8)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/anchors/breath__anchors__in__v01.wav` | Вдох. | `required` | 0.6 |
| `voice/anchors/breath__anchors__in__v02.wav` | Вдыхай. | `required` | 0.8 |
| `voice/anchors/breath__anchors__in__v03.wav` | Глубокий вдох. | `required` | 1.0 |
| `voice/anchors/breath__anchors__in__v04.wav` | Полный вдох. | `required` | 0.9 |
| `voice/anchors/breath__anchors__out__v01.wav` | Выдох. | `required` | 0.6 |
| `voice/anchors/breath__anchors__out__v02.wav` | Выдыхай. | `required` | 0.8 |
| `voice/anchors/breath__anchors__out__v03.wav` | Плавный выдох. | `required` | 1.0 |
| `voice/anchors/breath__anchors__out__v04.wav` | Выдох. | `required` | 0.8 |

### Подсказки во время дыхания (34)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/cues/breath__cues__belly__v01.wav` | Дыши животом, свободно и широко. | `random` | 2.2 |
| `voice/cues/breath__cues__belly__v02.wav` | Сначала наполняй воздухом живот. | `random` | 2.5 |
| `voice/cues/breath__cues__belly__v03.wav` | Не втягивай живот — дай ему расслабиться. | `random` | 2.5 |
| `voice/cues/breath__cues__belly__v04.wav` | Вдох идёт волной от живота к груди. | `random` | 2.2 |
| `voice/cues/breath__cues__chest__v01.wav` | Поднимай воздух выше, в грудную клетку. | `random` | 2.6 |
| `voice/cues/breath__cues__chest__v02.wav` | Живот, грудь — и плавный выдох. | `random` | 2.8 |
| `voice/cues/breath__cues__chest__v03.wav` | Почувствуй, как расходятся рёбра на вдохе. | `random` | 2.7 |
| `voice/cues/breath__cues__chest__v04.wav` | Не напрягай грудную клетку. | `random` | 2.3 |
| `voice/cues/breath__cues__circular__v01.wav` | Дыши непрерывно, без пауз. | `random` | 2.5 |
| `voice/cues/breath__cues__circular__v02.wav` | Вдох сразу переходит в выдох. | `random` | 2.9 |
| `voice/cues/breath__cues__circular__v03.wav` | Без резких остановок, как единый поток. | `random` | 2.7 |
| `voice/cues/breath__cues__circular__v04.wav` | Ровно, плавно, в одном ритме. | `random` | 2.2 |
| `voice/cues/breath__cues__wave__v01.wav` | Дыши как спокойная морская волна. | `random` | 1.9 |
| `voice/cues/breath__cues__wave__v02.wav` | Полный вдох, мягкий сброс. | `random` | 1.8 |
| `voice/cues/breath__cues__wave__v03.wav` | Пусть воздух легко входит и так же легко выходит. | `random` | 3.1 |
| `voice/cues/breath__cues__wave__v04.wav` | Как прилив: набрал воздух и спокойно выдохнул. | `random` | 2.5 |
| `voice/cues/breath__cues__release__v01.wav` | Не нужно выталкивать воздух с усилием. | `random` | 2.6 |
| `voice/cues/breath__cues__release__v02.wav` | Выдыхай легко, будто сбрасываешь груз. | `random` | 2.6 |
| `voice/cues/breath__cues__release__v03.wav` | Быстрый вдох — и плавный, расслабленный выдох. | `random` | 3.1 |
| `voice/cues/breath__cues__fingers__v01.wav` | Расслабь пальцы рук. | `random` | 1.8 |
| `voice/cues/breath__cues__fingers__v02.wav` | Не сжимай ладони, пусть кисти отдыхают. | `random` | 3.0 |
| `voice/cues/breath__cues__feet__v01.wav` | Расслабь стопы и пальцы ног. | `random` | 2.0 |
| `voice/cues/breath__cues__feet__v02.wav` | Почувствуй приятную тяжесть в ногах. | `random` | 3.0 |
| `voice/cues/breath__cues__face__v01.wav` | Разожми зубы, расслабь челюсть. | `random` | 1.8 |
| `voice/cues/breath__cues__face__v02.wav` | Отпусти язык от нёба, пусть лежит свободно. | `random` | 1.6 |
| `voice/cues/breath__cues__shoulders__v01.wav` | Разгладь точку между бровями. | `random` | 1.9 |
| `voice/cues/breath__cues__shoulders__v02.wav` | Опусти плечи подальше от ушей. | `random` | 1.7 |
| `voice/cues/breath__cues__sensations__v01.wav` | Вытяни и расслабь шею. | `random` | 3.4 |
| `voice/cues/breath__cues__sensations__v02.wav` | Прислушайся к телу, не торопись ничего оценивать. | `random` | 2.6 |
| `voice/cues/breath__cues__sensations__v03.wav` | Можешь почувствовать лёгкое тепло или покалывание. | `random` | 3.3 |
| `voice/cues/breath__cues__focus__v01.wav` | Это нормальные ощущения — просто наблюдай за ними. | `random` | 2.0 |
| `voice/cues/breath__cues__focus__v02.wav` | Держи внимание на дыхании. | `random` | 3.2 |
| `voice/cues/breath__cues__comfort__v01.wav` | Если отвлечёшься, спокойно вернись к ритму. | `random` | 2.7 |
| `voice/cues/breath__cues__comfort__v02.wav` | Если станет некомфортно, остановись и дыши обычно. | `random` | 3.6 |

### Счётчики (73)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/counts/breath__counts__left_10__v01.wav` | Ещё десять. | `if:cycles>10` | 1.3 |
| `voice/counts/breath__counts__left_10__v02.wav` | Осталось десять. | `if:cycles>10` | 1.6 |
| `voice/counts/breath__counts__left_10__v03.wav` | Десять до задержки. | `if:cycles>10` | 1.8 |
| `voice/counts/breath__counts__left_10__v04.wav` | Осталось десять вдохов. | `if:cycles>10` | 2.0 |
| `voice/counts/breath__counts__left_10__v05.wav` | Ещё десять циклов. | `if:cycles>10` | 1.8 |
| `voice/counts/breath__counts__left_10__v06.wav` | Всего десять вдохов. | `if:cycles>10` | 1.9 |
| `voice/counts/breath__counts__left_5__v01.wav` | Ещё пять. | `if:cycles>5` | 1.2 |
| `voice/counts/breath__counts__left_5__v02.wav` | Осталось пять. | `if:cycles>5` | 1.4 |
| `voice/counts/breath__counts__left_5__v03.wav` | Последние пять вдохов. | `if:cycles>5` | 2.2 |
| `voice/counts/breath__counts__left_5__v04.wav` | Осталось пять вдохов. | `if:cycles>5` | 1.9 |
| `voice/counts/breath__counts__left_5__v05.wav` | Ещё пять циклов. | `if:cycles>5` | 1.7 |
| `voice/counts/breath__counts__left_5__v06.wav` | Финальные пять вдохов. | `if:cycles>5` | 2.0 |
| `voice/counts/breath__counts__left_1__v01.wav` | Последний раз. | `if:cycles>1` | 1.3 |
| `voice/counts/breath__counts__left_1__v02.wav` | Финальный вдох. | `if:cycles>1` | 1.4 |
| `voice/counts/breath__counts__left_1__v03.wav` | Последний глубокий вдох. | `if:cycles>1` | 1.9 |
| `voice/counts/any__counts__round_01__v01.wav` | Раунд первый. | `if:round=1 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_02__v01.wav` | Раунд второй. | `if:round=2 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_03__v01.wav` | Раунд третий. | `if:round=3 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_04__v01.wav` | Раунд четвёртый. | `if:round=4 and round!=last` | 1.4 |
| `voice/counts/any__counts__round_05__v01.wav` | Раунд пятый. | `if:round=5 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_06__v01.wav` | Раунд шестой. | `if:round=6 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_07__v01.wav` | Раунд седьмой. | `if:round=7 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_08__v01.wav` | Раунд восьмой. | `if:round=8 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_09__v01.wav` | Раунд девятый. | `if:round=9 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_10__v01.wav` | Раунд десятый. | `if:round=10 and round!=last` | 1.3 |
| `voice/counts/any__counts__round_next__v01.wav` | Следующий раунд. | `if:round>10 and round!=last` | 1.4 |
| `voice/counts/any__counts__round_final__v01.wav` | Финальный раунд. | `if:round=last` | 1.4 |
| `voice/counts/recovery__counts__num_01__v01.wav` | Один. | `required` | 0.7 |
| `voice/counts/recovery__counts__num_02__v01.wav` | Два. | `required` | 0.7 |
| `voice/counts/recovery__counts__num_03__v01.wav` | Три. | `required` | 0.7 |
| `voice/counts/recovery__counts__num_04__v01.wav` | Четыре. | `required` | 0.8 |
| `voice/counts/recovery__counts__num_05__v01.wav` | Пять. | `required` | 0.7 |
| `voice/counts/retention__counts__hold_15s__v01.wav` | Задержка на пятнадцать секунд. | `if:retention_mode=timer and retention=15` | 2.6 |
| `voice/counts/retention__counts__hold_20s__v01.wav` | Задержка на двадцать секунд. | `if:retention_mode=timer and retention=20` | 2.5 |
| `voice/counts/retention__counts__hold_25s__v01.wav` | Задержка на двадцать пять секунд. | `if:retention_mode=timer and retention=25` | 2.8 |
| `voice/counts/retention__counts__hold_30s__v01.wav` | Задержка на тридцать секунд. | `if:retention_mode=timer and retention=30` | 2.5 |
| `voice/counts/retention__counts__hold_40s__v01.wav` | Задержка на сорок секунд. | `if:retention_mode=timer and retention=40` | 2.5 |
| `voice/counts/retention__counts__hold_45s__v01.wav` | Задержка на сорок пять секунд. | `if:retention_mode=timer and retention=45` | 2.7 |
| `voice/counts/retention__counts__hold_50s__v01.wav` | Задержка на пятьдесят секунд. | `if:retention_mode=timer and retention=50` | 2.6 |
| `voice/counts/retention__counts__hold_60s__v01.wav` | Задержка на одну минуту. | `if:retention_mode=timer and retention=60` | 2.3 |
| `voice/counts/retention__counts__hold_75s__v01.wav` | Задержка на минуту пятнадцать. | `if:retention_mode=timer and retention=75` | 2.6 |
| `voice/counts/retention__counts__hold_90s__v01.wav` | Задержка на полторы минуты. | `if:retention_mode=timer and retention=90` | 2.4 |
| `voice/counts/retention__counts__hold_120s__v01.wav` | Задержка на две минуты. | `if:retention_mode=timer and retention=120` | 2.2 |
| `voice/counts/retention__counts__hold_150s__v01.wav` | Задержка на две с половиной минуты. | `if:retention_mode=timer and retention=150` | 2.9 |
| `voice/counts/retention__counts__hold_180s__v01.wav` | Задержка на три минуты. | `if:retention_mode=timer and retention=180` | 2.3 |
| `voice/counts/retention__counts__left_60s__v01.wav` | Осталась минута. | `if:retention_mode=timer and retention>=90` | 1.6 |
| `voice/counts/retention__counts__left_60s__v02.wav` | Ещё одна минута. | `if:retention_mode=timer and retention>=90` | 1.6 |
| `voice/counts/retention__counts__left_60s__v03.wav` | Осталось шестьдесят секунд. | `if:retention_mode=timer and retention>=90` | 2.1 |
| `voice/counts/retention__counts__left_50s__v01.wav` | Осталось пятьдесят секунд. | `if:retention_mode=timer and retention>=100` | 2.0 |
| `voice/counts/retention__counts__left_50s__v02.wav` | Ещё пятьдесят секунд. | `if:retention_mode=timer and retention>=100` | 1.8 |
| `voice/counts/retention__counts__left_45s__v01.wav` | Осталось сорок пять секунд. | `if:retention_mode=timer and retention>=90` | 2.2 |
| `voice/counts/retention__counts__left_45s__v02.wav` | Ещё сорок пять секунд. | `if:retention_mode=timer and retention>=90` | 2.0 |
| `voice/counts/retention__counts__left_40s__v01.wav` | Осталось сорок секунд. | `if:retention_mode=timer and retention>=80` | 1.9 |
| `voice/counts/retention__counts__left_40s__v02.wav` | Ещё сорок секунд. | `if:retention_mode=timer and retention>=80` | 1.8 |
| `voice/counts/retention__counts__left_35s__v01.wav` | Осталось тридцать пять секунд. | `if:retention_mode=timer and retention>=70` | 2.2 |
| `voice/counts/retention__counts__left_35s__v02.wav` | Ещё тридцать пять секунд. | `if:retention_mode=timer and retention>=70` | 2.0 |
| `voice/counts/retention__counts__left_30s__v01.wav` | Осталось тридцать секунд. | `if:retention_mode=timer and retention>=60` | 2.0 |
| `voice/counts/retention__counts__left_30s__v02.wav` | Ещё тридцать секунд. | `if:retention_mode=timer and retention>=60` | 1.8 |
| `voice/counts/retention__counts__left_30s__v03.wav` | Всего тридцать секунд. | `if:retention_mode=timer and retention>=60` | 1.9 |
| `voice/counts/retention__counts__left_30s__v04.wav` | Осталось полминуты. | `if:retention_mode=timer and retention>=60` | 1.7 |
| `voice/counts/retention__counts__left_25s__v01.wav` | Осталось двадцать пять секунд. | `if:retention_mode=timer and retention>=50` | 2.2 |
| `voice/counts/retention__counts__left_25s__v02.wav` | Ещё двадцать пять секунд. | `if:retention_mode=timer and retention>=50` | 2.0 |
| `voice/counts/retention__counts__left_20s__v01.wav` | Осталось двадцать секунд. | `if:retention_mode=timer and retention>=40` | 1.9 |
| `voice/counts/retention__counts__left_20s__v02.wav` | Ещё двадцать секунд. | `if:retention_mode=timer and retention>=40` | 1.8 |
| `voice/counts/retention__counts__left_20s__v03.wav` | Всего двадцать секунд. | `if:retention_mode=timer and retention>=40` | 1.9 |
| `voice/counts/retention__counts__left_15s__v01.wav` | Осталось пятнадцать секунд. | `if:retention_mode=timer and retention>=30` | 2.0 |
| `voice/counts/retention__counts__left_15s__v02.wav` | Ещё пятнадцать секунд. | `if:retention_mode=timer and retention>=30` | 1.9 |
| `voice/counts/retention__counts__left_15s__v03.wav` | Почти всё, пятнадцать секунд. | `if:retention_mode=timer and retention>=30` | 2.3 |
| `voice/counts/retention__counts__left_10s__v01.wav` | Осталось десять секунд. | `if:retention_mode=timer and retention>=20` | 1.8 |
| `voice/counts/retention__counts__left_10s__v02.wav` | Ещё десять секунд. | `if:retention_mode=timer and retention>=20` | 1.7 |
| `voice/counts/retention__counts__left_10s__v03.wav` | Всего десять секунд. | `if:retention_mode=timer and retention>=20` | 1.7 |
| `voice/counts/retention__counts__left_10s__v04.wav` | Последние десять секунд. | `if:retention_mode=timer and retention>=20` | 1.9 |
| `voice/counts/retention__counts__almost__v01.wav` | Почти готово. | `if:retention_mode=timer and retention>=30` | 1.4 |

### Переходы (13)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/transitions/intro__transitions__start_breathing__v01.wav` | Начинаем дышать. | `required` | 1.8 |
| `voice/transitions/breath__transitions__to_hold__v01.wav` | Сделай выдох и задержи дыхание. | `required` | 3.6 |
| `voice/transitions/breath__transitions__to_hold__v02.wav` | Плавно выдохни и задержи дыхание. | `required` | 2.8 |
| `voice/transitions/breath__transitions__to_hold__v03.wav` | Последний глубокий вдох — и плавный выдох с задержкой дыхания. | `required` | 5.6 |
| `voice/transitions/retention__transitions__to_recovery__v01.wav` | Готовься к глубокому вдоху. | `required` | 2.2 |
| `voice/transitions/retention__transitions__to_recovery__v02.wav` | Приготовься к вдоху. | `required` | 1.9 |
| `voice/transitions/retention__transitions__to_recovery__v03.wav` | Восстановительный вдох. | `required` | 1.8 |
| `voice/transitions/recovery__transitions__to_next__v01.wav` | Возвращаемся к дыханию. | `if:round!=last` | 2.4 |
| `voice/transitions/recovery__transitions__to_next__v02.wav` | Начинаем заново. | `if:round!=last` | 1.7 |
| `voice/transitions/recovery__transitions__to_next__v03.wav` | Переходим к следующему раунду. | `if:round!=last` | 2.1 |
| `voice/transitions/recovery__transitions__to_outro__v01.wav` | Это был финальный раунд. | `if:round=last` | 2.1 |
| `voice/transitions/recovery__transitions__to_outro__v02.wav` | Активная часть завершена. | `if:round=last` | 2.2 |
| `voice/transitions/recovery__transitions__to_outro__v03.wav` | Теперь можно просто отдохнуть. | `if:round=last` | 2.5 |

### Задержка (30)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/retention/retention__retention__start__v01.wav` | Просто расслабься на задержке дыхания. | `required` | 2.8 |
| `voice/retention/retention__retention__start__v02.wav` | Сохраняй спокойствие, ты в безопасности. | `required` | 2.7 |
| `voice/retention/retention__retention__encourage__v01.wav` | Отлично получается. | `random` | 1.8 |
| `voice/retention/retention__retention__manual__v01.wav` | Вдохни, как только будешь готов. | `if:retention_mode=manual` | 2.3 |
| `voice/retention/retention__retention__manual__v02.wav` | Делай следующий вдох, когда захочется. | `if:retention_mode=manual` | 2.8 |
| `voice/retention/retention__retention__permission__v01.wav` | Не терпи через силу — прислушивайся к себе. | `random` | 2.9 |
| `voice/retention/retention__retention__permission__v02.wav` | Твой комфорт сейчас важнее всего. | `random` | 2.2 |
| `voice/retention/retention__retention__relax__v01.wav` | Не двигайся, дай телу полностью отдохнуть. | `random` | 2.7 |
| `voice/retention/retention__retention__relax__v02.wav` | Сейчас от тебя ничего не требуется. | `random` | 2.5 |
| `voice/retention/retention__retention__relax__v03.wav` | Сбрось остатки напряжения. | `random` | 2.3 |
| `voice/retention/retention__retention__relax__v04.wav` | Почувствуй, как тело становится тяжелее и теплее. | `random` | 2.6 |
| `voice/retention/retention__retention__relax__v05.wav` | Расслабь все мышцы разом. | `random` | 2.1 |
| `voice/retention/retention__retention__warmth__v01.wav` | Обрати внимание на тепло в ладонях. | `random` | 2.2 |
| `voice/retention/retention__retention__warmth__v02.wav` | Почувствуй тепло в стопах. | `random` | 2.5 |
| `voice/retention/retention__retention__warmth__v03.wav` | Ощути, как расслабляется кожа на лице. | `random` | 2.4 |
| `voice/retention/retention__retention__pulse__v01.wav` | Почувствуй спокойное биение сердца. | `random` | 2.2 |
| `voice/retention/retention__retention__pulse__v02.wav` | Прислушайся к своему пульсу. | `random` | 1.9 |
| `voice/retention/retention__retention__pulse__v03.wav` | Тихо прислушайся к себе. | `random` | 2.3 |
| `voice/retention/retention__retention__scan__v01.wav` | Расслабь кожу головы и виски. | `random` | 2.4 |
| `voice/retention/retention__retention__scan__v02.wav` | Сними напряжение с век и области вокруг глаз. | `random` | 2.4 |
| `voice/retention/retention__retention__scan__v03.wav` | Опусти плечи ещё ниже, пусть полностью отдохнут. | `random` | 2.4 |
| `voice/retention/retention__retention__scan__v04.wav` | Почувствуй, как расслаблены руки до кончиков пальцев. | `random` | 3.3 |
| `voice/retention/retention__retention__scan__v05.wav` | Поясница и спина мягко растекаются по опоре. | `random` | 3.1 |
| `voice/retention/retention__retention__scan__v06.wav` | Полностью расслабь живот. | `random` | 2.6 |
| `voice/retention/retention__retention__scan__v07.wav` | Пусть волна спокойствия пройдёт до самых стоп. | `random` | 3.3 |
| `voice/retention/retention__retention__presence__v01.wav` | Наслаждайся этой тишиной. | `random` | 2.6 |
| `voice/retention/retention__retention__presence__v02.wav` | Мысли могут приходить — просто не задерживайся на них. | `random` | 2.9 |
| `voice/retention/retention__retention__presence__v03.wav` | Побудь в этом спокойном состоянии. | `random` | 1.9 |
| `voice/retention/retention__retention__presence__v04.wav` | Ничего не контролируй, просто наблюдай. | `random` | 2.3 |
| `voice/retention/retention__retention__presence__v05.wav` | Всё хорошо, просто отдыхай. | `random` | 2.1 |

### Восстановительный вдох (15)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/recovery/recovery__recovery__inhale__v01.wav` | Глубокий вдох. | `required` | 1.6 |
| `voice/recovery/recovery__recovery__inhale__v02.wav` | Вдохни полной грудью. | `required` | 2.0 |
| `voice/recovery/recovery__recovery__hold__v01.wav` | Держим дыхание. | `required` | 1.4 |
| `voice/recovery/recovery__recovery__hold__v02.wav` | Спокойно удерживай воздух. | `required` | 2.1 |
| `voice/recovery/recovery__recovery__exhale__v01.wav` | И выдох. | `required` | 1.5 |
| `voice/recovery/recovery__recovery__exhale__v02.wav` | Теперь выдохни и полностью расслабься. | `required` | 2.4 |
| `voice/recovery/recovery__recovery__hold_10s__v01.wav` | Держим десять секунд. | `if:recovery=10` | 2.3 |
| `voice/recovery/recovery__recovery__hold_length__v01.wav` | Держим пятнадцать секунд. | `if:recovery=15` | 2.5 |
| `voice/recovery/recovery__recovery__hold_20s__v01.wav` | Держим двадцать секунд. | `if:recovery=20` | 2.4 |
| `voice/recovery/recovery__recovery__hold_30s__v01.wav` | Держим тридцать секунд. | `if:recovery=30` | 2.4 |
| `voice/recovery/recovery__recovery__soften__v01.wav` | Расслабь лицо, челюсть и плечи. | `random` | 2.2 |
| `voice/recovery/recovery__recovery__soften__v02.wav` | Без лишнего напряжения. | `random` | 2.5 |
| `voice/recovery/recovery__recovery__feel__v01.wav` | Почувствуй наполненность в грудной клетке. | `random` | 2.9 |
| `voice/recovery/recovery__recovery__feel__v02.wav` | Отметь, как изменилось состояние тела. | `random` | 2.7 |
| `voice/recovery/recovery__recovery__permission__v01.wav` | Выдыхай раньше, если захочется. | `random` | 2.6 |

### Завершение (11)

| Путь и имя файла | Текст (RU) | Условие | с |
|---|---|---|---|
| `voice/outro/outro__outro__natural__v01.wav` | Возвращайся к обычному дыханию. | `required` | 3.2 |
| `voice/outro/outro__outro__natural__v02.wav` | Теперь дыши свободно и легко. | `required` | 2.8 |
| `voice/outro/outro__outro__rest__v01.wav` | Полежи немного и прислушайся к ощущениям. | `random` | 3.3 |
| `voice/outro/outro__outro__rest__v02.wav` | Можешь ещё чуть-чуть побыть в этом спокойствии. | `random` | 2.8 |
| `voice/outro/outro__outro__thanks__v01.wav` | Молодец, что нашёл время для себя. | `random` | 2.5 |
| `voice/outro/outro__outro__move__v01.wav` | Мягко пошевели пальцами рук и ног. | `required` | 2.9 |
| `voice/outro/outro__outro__move__v02.wav` | Потянись или слегка подвигай кистями и стопами. | `required` | 3.2 |
| `voice/outro/outro__outro__eyes__v01.wav` | Когда будешь готов, спокойно открой глаза. | `random` | 2.6 |
| `voice/outro/outro__outro__slowly__v01.wav` | Не вставай резко, дай себе минуту. | `random` | 2.1 |
| `voice/outro/outro__outro__goodbye__v01.wav` | Практика завершена. Хорошего самочувствия. | `required` | 2.8 |
| `voice/outro/outro__outro__goodbye__v02.wav` | Спасибо за практику. До встречи. | `required` | 3.1 |

## 4. Как удобнее записать / сгенерить (батчи)

Если генерируешь одним-несколькими WAV в `raw/`, оставляй между фразами **1.2–1.8 с тишины** — потом нарежем и перепроверим всё через локальный Whisper (`ggml-medium.bin`):

1. `raw/ru_01_intro_safety.wav` — Приветствие (11) + Безопасность (4) = **15 фраз**
2. `raw/ru_02_anchors_transitions.wav` — Якоря (8) + Переходы (13) = **21 фраза**
3. `raw/ru_03_cues.wav` — Подсказки во время дыхания = **34 фразы**
4. `raw/ru_04_counts_rounds.wav` — `left_10/5/1` (15) + `round_*` (12) + `num_01..05` (5) = **32 фразы**
5. `raw/ru_05_counts_holds.wav` — `hold_*s` (13) + `left_*s` / `almost` (28) = **41 фраза**
6. `raw/ru_06_retention.wav` — Задержка = **30 фраз**
7. `raw/ru_07_recovery_outro.wav` — Восстановление (15) + Завершение (11) = **26 фраз**
