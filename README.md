# MakroNytt

Statisk makroside for GitHub Pages. Fanene, diagrammene og teksten er de samme som i den kjørende siden. Tallene ligger i `dashboard.json`. Historikken som neste kjøring trenger, ligger i `history/store.json` på den publiserte siden.

## Oppdatering

GitHub Actions kjører `Oppdater MakroNytt` ved minutt 7, 22, 37 og 52 hver time, og når noen starter den manuelt. Jobben henter forrige publiserte historikk, henter nye tall, bygger siden og publiserer den på nytt. Den lager ingen ny git-commit. Hvis den publiserte historikken mangler, brukes den nyeste av repo-historikken og Actions-cachen, slik at nyere slipp ikke blir overskrevet av en eldre startfil.

Hvis en kilde feiler, blir forrige gode tall stående. Hvis ingen kilde svarer, stopper jobben og den forrige publiserte siden blir liggende.

`Sist oppdatert` er tidspunktet da dataene sist ble hentet, vist i Oslo-tid. En åpen side henter `dashboard.json` på nytt hvert minutt.

## Første publisering

1. Legg innholdet i denne mappen på `main` i det offentlige repoet.
2. Åpne Settings → Pages og sett Source til GitHub Actions.
3. Åpne Actions → Oppdater MakroNytt → Run workflow.

Siden blir liggende på `https://<bruker>.github.io/<repo>/`.

Planlagte kjøringer i et offentlig repo blir slått av etter 60 dager uten aktivitet i repoet. Slå workflowen på igjen under Actions hvis det skjer.
