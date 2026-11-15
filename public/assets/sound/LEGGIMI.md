# Registrazioni del clima (facoltative)

Se in questa cartella ci sono questi file, il mondo li usa al posto del suono generato. Senza file funziona lo stesso.

| file | cosa | come deve essere |
|---|---|---|
| `rain.ogg` o `rain.mp3` | pioggia leggera e continua | anello di 20-60 secondi senza stacco fra fine e inizio, senza tuoni dentro |
| `wind.ogg` o `wind.mp3` | vento leggero | anello di 20-60 secondi, senza uccelli o altri suoni riconoscibili |
| `thunder-1` … `thunder-4` (`.ogg` o `.mp3`) | un tuono ciascuno | colpo singolo, 3-8 secondi, senza pioggia sotto |

Diritti: lo stream va in onda 24 ore su 24 e può ricevere donazioni, quindi servono solo file **CC0 / pubblico dominio** o con licenza che permette l'uso commerciale senza attribuzione in onda. Segnare qui sotto, per ogni file, da dove viene e con che licenza.

| file | fonte (indirizzo della pagina) | licenza | autore |
|---|---|---|---|
| `rain.ogg` | https://commons.wikimedia.org/wiki/File:Rain_(1).ogg (da pdsounds.org) | Pubblico dominio | ezwa |
| `thunder-1.ogg` … `thunder-4.ogg` | https://commons.wikimedia.org/wiki/File:Thunderstorm_after_hot_summer_day_17_minutes_01_of_04.ogg (da pdsounds.org) | Pubblico dominio | stephan |

Come sono stati preparati (11/11/2026, con ffmpeg):
- `rain.ogg`: secondi 4-40 della registrazione, fine sfumata sull'inizio per 3 secondi (anello di 33 secondi senza stacco), volume normalizzato.
- `thunder-N.ogg`: i quattro colpi più forti della registrazione del temporale (ai secondi 159,8, 52,0, 33,5 e 6,5), 8 secondi l'uno, con entrata e uscita sfumate. Sotto resta un po' di pioggia della registrazione originale.
- Per il vento non c'era niente di adatto e libero su Wikimedia Commons: resta il suono generato.
- Scelti e preparati senza poterli ascoltare: il giudizio a orecchio è di Antonio.
