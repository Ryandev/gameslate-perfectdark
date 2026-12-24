# Values

- **VALUES-01** Joanna's health, shield and position are shown as the game holds them, even past
  what normal play allows (a bar past full, a position outside any level); a difficulty number
  the game has no difficulty for is labelled with its number, never as Agent, and the rest of the
  state kept; a failed read of it gives no state at all, as the stage flags' does (the core
  would rank a missing difficulty as Agent's). Only the label is raw: the stage's
  objectives and hints rank a difficulty they don't list as the lowest (the core's filters).
  _(the maintainer, 2026-12-17: "If someone has hacked the game, we should be as authentic to the
  game memory data as we can, if they have stats above 999 show it")_
- **VALUES-02** In a mission, the Items page counts Joanna's ammo by type, the rounds loaded in
  her hands included, for each type she has rounds of or carries a weapon for (an empty gun reads
  0; what is thrown: VALUES-06), and the seconds the cloaking device has left. Anywhere her weapons aren't read, no ammo is shown, never a 0.
  _(the lead session, 2026-12-23: the inventory said nothing about ammo)_
- **VALUES-03** Each item has one name wherever the app writes it, and it's the game's own: a key
  card reads as its mission calls it ("Medlab 2 Key Card", "Door Key"), not a number or a letter;
  the CamSpy is the DrugSpy at the Air Base and the BombSpy in Chicago and Mr. Blonde's Revenge;
  the Data Uplink is also the Reprogrammer, as Chicago's setup file renames it, so the clue about
  the cab shows while Joanna holds it. _(the lead session, 2026-12-23: the list said "Security
  Keycard C", the clue never showed)_
- **VALUES-04** In a mission, the Items page shows Joanna's shield as a percentage, 0% with none.
  _(the lead session, 2026-12-23: it was read, and shown nowhere)_
- **VALUES-05** The Items page's Gear list has everything the game's own inventory menu lists: a
  mission's own things (key cards, a disguise, a bomb) as soon as Joanna has them, not only once
  she holds one, and none of what the menu leaves out, such as a grenade she has thrown. The All Guns
  cheat's guns aren't listed. _(the lead session, 2026-12-23: Mr. Blonde's
  Revenge's menu listed the Skedar bomb, the app didn't until it was in hand)_
- **VALUES-06** What is thrown or used up (grenades, mines, knives, boosts) is counted as the game
  counts it, the one in Joanna's hand included, and only while she has it, as the game's own list
  does. Once every mine is laid the game keeps them listed, the detonator in her hand, so the Items
  page says "All used", not a bare 0. _(the maintainer, 2026-12-24: "ammo counters work, but mine
  lists 0 remote mines")_
