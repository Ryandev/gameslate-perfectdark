import type { ReferenceRow } from '@mabelguide/sdk';

/*
 * The Ref page's manual text for Perfect Dark (the 2000 Nintendo 64 release the PC port is built
 * from; not the 2010 Xbox Live Arcade remaster, whose controls differ), in our own words from
 * sources that agree (the commit names them). When each entry shows is manual.ts's call. Game text
 * (briefings, dialogue, the Information Center's profiles) is never quoted here
 * (data-licensing.md).
 */

/** The story's parts: one per mission of the campaign, by its stage id (ids.ts). */
export type PdStoryStage =
    | 'defection'
    | 'investigation'
    | 'extraction'
    | 'villa'
    | 'chicago'
    | 'g5_building'
    | 'infiltration'
    | 'rescue'
    | 'escape'
    | 'air_base'
    | 'air_force_one'
    | 'crash_site'
    | 'pelagic_ii'
    | 'deep_sea'
    | 'defense'
    | 'attack_ship'
    | 'skedar_ruins';

export interface PdText {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

export interface PdStoryText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

/** A person or an enemy: named from the start (`metIn` null) or once the mission they are first
 * met in is complete. */
export interface PdMet {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    readonly notes?: readonly string[];
    readonly metIn: PdStoryStage | null;
}

export interface PdHowTo {
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const PD_BACKSTORY: readonly PdText[] = [
    {
        id: 'datadyne',
        title: 'dataDyne',
        summary: 'The weapons giant whose tower is Joanna’s first target.',
        notes: [
            'Its chief, Cassandra de Vries, has made it one of the richest companies on Earth, and she has no love for Carrington’s people.',
            'The year is 2023.',
        ],
    },
    {
        id: 'institute',
        title: 'The Carrington Institute',
        summary: 'Daniel Carrington’s outfit, and Joanna’s employer.',
        notes: ['Joanna works for it as a spy, though the world knows it for its science.'],
    },
    {
        id: 'first-mission',
        title: 'Joanna’s first mission',
        summary: 'Someone inside dataDyne has asked for help getting out.',
        notes: [
            'The insider is Dr. Caroll, who wants no further part in the project he was put on.',
            'Carrington gives the job to Joanna Dark, though she has never yet worked outside the training rooms.',
        ],
    },
];

export const PD_STORY: Readonly<Record<PdStoryStage, PdStoryText>> = {
    defection: {
        title: 'dataDyne Central: Defection',
        summary: 'Joanna’s first night in the field begins on dataDyne’s roof.',
        notes: [
            'This is where Joanna first meets Cassandra de Vries face to face, in her office, and leaves her breathing.',
        ],
    },
    investigation: {
        title: 'dataDyne Central: Investigation',
        summary: 'Under the tower, the labs hide dataDyne’s strangest experiments.',
        notes: [
            'Joanna slips past the researchers, sparing every one of them, and works deeper toward Dr. Caroll.',
        ],
    },
    extraction: {
        title: 'dataDyne Central: Extraction',
        summary: 'Getting the defector out turns into a running battle.',
        notes: [
            'The fight here is with Cassandra’s personal guard, and the prize is getting Dr. Caroll home.',
        ],
    },
    villa: {
        title: 'Carrington Villa: Hostage One',
        summary: 'dataDyne strikes back at the Institute’s founder.',
        notes: [
            'Dr. Caroll is an AI, dataDyne’s own work.',
            'Carrington comes home safe; the AI does not.',
        ],
    },
    chicago: {
        title: 'Chicago: Stealth',
        summary: 'dataDyne’s trail leads to the G5 Building in Chicago.',
        notes: [
            'Joanna works the street outside unseen, and a staged accident gets her through the door.',
        ],
    },
    g5_building: {
        title: 'G5 Building: Reconnaissance',
        summary: 'Inside G5, Joanna spies on the people behind the plot.',
        notes: [
            'The plot turns out to be about a ship: the Pelagic II, a research vessel only the President can release, which makes him a target.',
            'Cassandra is not alone in it. Mr. Blonde sits at her table, and so does Trent Easton of the NSA.',
            'She also gets away with a stored copy of Dr. Caroll’s original personality.',
        ],
    },
    infiltration: {
        title: 'Area 51: Infiltration',
        summary: 'The Institute’s next fight is inside Area 51.',
        notes: [
            'The base’s guards include one of the Institute’s own, Jonathan, and someone held there may still be alive.',
        ],
    },
    rescue: {
        title: 'Area 51: Rescue',
        summary: 'Deep in the base, Joanna reaches the survivor before the surgeons do.',
        notes: ['The survivor is a visitor from another world, the one the Institute calls Elvis.'],
    },
    escape: {
        title: 'Area 51: Escape',
        summary: 'Three fugitives leave Area 51 by air.',
        notes: ['Elvis is a Maian, one of the people the Institute has quietly been working with.'],
    },
    air_base: {
        title: 'Air Base: Espionage',
        summary: 'The conspiracy’s next move comes at an air base in Alaska.',
        notes: [
            'The plotters mean to strike aboard Air Force One, so Joanna has to be on it when it takes off; at the base she passes for one of its flight attendants.',
        ],
    },
    air_force_one: {
        title: 'Air Force One: Antiterrorism',
        summary: 'In the air, Joanna races the kidnappers to the plane’s most important passenger.',
        notes: [
            'Air Force One never lands: a strange craft has clamped onto it, and breaking it loose brings the plane down. The President is clear of it by then, in the escape pod.',
        ],
    },
    crash_site: {
        title: 'Crash Site: Confrontation',
        summary: 'Down in the wilderness, the plotters make their last move.',
        notes: [
            'The conspiracy’s plan was a grown copy of the President all along, and it ends here.',
            'The Mr. Blondes who hunt her here are a disguise: under it are the Skedar, the aliens backing dataDyne.',
        ],
    },
    pelagic_ii: {
        title: 'Pelagic II: Exploration',
        summary: 'The plotters stop waiting for permission.',
        notes: [
            'Elvis is at Joanna’s side for this one, and by the end they are ready to follow it down.',
        ],
    },
    deep_sea: {
        title: 'Deep Sea: Nullify Threat',
        summary: 'The ocean floor is where the whole plot has been heading.',
        notes: [
            'The copy of Dr. Caroll that Joanna took from the G5 Building is what turns the day, and the weapon never fires.',
        ],
    },
    defense: {
        title: 'Carrington Institute: Defense',
        summary: 'The Skedar bring the fight into the Institute’s own halls.',
        notes: ['The enemy is inside the Institute, and Joanna ends the mission a prisoner.'],
    },
    attack_ship: {
        title: 'Attack Ship: Covert Assault',
        summary: 'Joanna breaks out of a Skedar ship in deep space.',
        notes: [
            'A fellow prisoner, Cassandra, buys her the moment she needs.',
            'The Skedar home world is where the last fight waits, and Joanna arrives there in a Skedar ship of her own.',
        ],
    },
    skedar_ruins: {
        title: 'Skedar Ruins: Battle Shrine',
        summary: 'On the Skedar world, Joanna takes the fight into their holiest place.',
        notes: [
            'By the time the Maian fleet’s guns reach the shrine, Joanna and Elvis are gone, and the Skedar leader is already dead at her hand.',
        ],
    },
};

export const PD_PEOPLE: readonly PdMet[] = [
    {
        id: 'joanna',
        title: 'Joanna Dark',
        summary: 'The Institute’s top trainee, and the agent you play.',
        where: 'In every mission, starting with her first.',
        notes: ['Her nickname, Perfect Dark, comes from her training results.'],
        metIn: null,
    },
    {
        id: 'carrington',
        title: 'Daniel Carrington',
        summary: 'The founder of the Institute, and the voice in your briefings.',
        where: 'Speaks to Joanna from the first mission.',
        metIn: null,
    },
    {
        id: 'caroll',
        title: 'Dr. Caroll',
        summary: 'The defector, and the reason for Joanna’s first mission.',
        where: 'Held in the labs below dataDyne’s tower.',
        metIn: null,
    },
    {
        id: 'cassandra',
        title: 'Cassandra de Vries',
        summary: 'The head of dataDyne, and Carrington’s rival.',
        where: 'In dataDyne’s tower, where you must take her key without killing her.',
        metIn: null,
    },
    {
        id: 'trent',
        title: 'Trent Easton',
        summary: 'The NSA director, and Cassandra’s partner in a conspiracy.',
        where: 'On Joanna’s film of the meeting in the G5 Building.',
        metIn: 'g5_building',
    },
    {
        id: 'blonde',
        title: 'Mr. Blonde',
        summary: 'A smooth stranger who sits in on the plotters’ meeting.',
        where: 'On Joanna’s film of the meeting in the G5 Building.',
        metIn: 'g5_building',
    },
    {
        id: 'president',
        title: 'The President',
        summary: 'The leader the conspirators plan to take.',
        where: 'Named at the G5 Building meeting; Joanna reaches him later.',
        metIn: 'g5_building',
    },
    {
        id: 'jonathan',
        title: 'Jonathan',
        summary: 'An Institute agent working undercover as a guard.',
        where: 'Inside Area 51, past the hangar lift.',
        metIn: 'infiltration',
    },
    {
        id: 'elvis',
        title: 'Elvis',
        summary: 'A visitor from another world, and a friend of the Institute.',
        where: 'Held in a lab at Area 51.',
        metIn: 'rescue',
    },
];

export const PD_HOW_TO_PLAY: readonly PdHowTo[] = [
    {
        id: 'controls',
        title: 'The controller',
        summary: 'The default layout, called Control Style 1.1.',
        rows: [
            {
                label: 'Control Stick',
                detail: 'Walk forward and back, and turn.',
                buttons: ['stick'],
                short: 'Walk and turn',
            },
            {
                label: 'Control Stick, while aiming',
                detail: 'Move the crosshair.',
                buttons: ['stick'],
                when: ['aiming'],
                short: 'Move the crosshair',
            },
            {
                label: 'Z Button',
                detail: 'Fire the weapon in your hands, or throw a punch.',
                buttons: ['Z'],
                short: 'Fire or punch',
            },
            {
                label: 'L or R Button',
                detail: 'Hold to aim. You stand still while you do.',
                buttons: ['L', 'R'],
                when: ['held'],
                short: 'Aim',
            },
            {
                label: 'A Button',
                detail: 'Switch to the next weapon or item you carry.',
                buttons: ['A'],
                short: 'Next weapon or item',
            },
            {
                label: 'A Button, held',
                detail: 'Open the inventory, and pick from it with the Control Stick.',
                buttons: ['A'],
                when: ['held'],
                short: 'Open the inventory',
            },
            {
                label: 'B Button',
                detail: 'Use things: doors, lifts and computers.',
                buttons: ['B'],
                short: 'Use doors, lifts, computers',
            },
            {
                label: 'B Button, to reload',
                detail: 'Reload your weapon.',
                buttons: ['B'],
                short: 'Reload',
            },
            {
                label: 'B Button, held',
                detail: 'Switch the weapon to its other function, and back again.',
                buttons: ['B'],
                when: ['held'],
                short: 'Switch weapon function',
            },
            {
                label: 'A and B Buttons together',
                detail: 'Set off the remote mines you have planted.',
                buttons: ['B'],
                with: ['A'],
                short: 'Set off remote mines',
            },
            {
                label: 'C Buttons up and down',
                detail: 'Look up and down.',
                buttons: ['cup', 'cdown'],
                short: 'Look up and down',
            },
            {
                label: 'C Buttons left and right',
                detail: 'Sidestep.',
                buttons: ['cleft', 'cright'],
                short: 'Sidestep',
            },
            {
                label: 'Start',
                detail: 'Pause the game and look at your objectives.',
                buttons: ['start'],
                short: 'Pause, see objectives',
            },
        ],
    },
    {
        id: 'aiming',
        title: 'Aiming and peeking',
        summary: 'Hold L or R to stop and aim.',
        rows: [
            {
                label: 'Look round a corner',
                detail: 'Hold R and tap a sideways C Button. If someone is there you are already aiming, and letting go of the C Button steps you back.',
                buttons: ['cleft', 'cright'],
                with: ['R'],
            },
        ],
        notes: [
            'With a gun in hand, holding L or R puts you in aim mode: the Control Stick now moves the crosshair and you stand in place.',
        ],
    },
    {
        id: 'crouching',
        title: 'Crouching',
        rows: [
            {
                label: 'Crouch',
                detail: 'Hold R and tap the down C Button.',
                buttons: ['cdown'],
                with: ['R'],
            },
            {
                label: 'Stand again',
                detail: 'Hold R and tap the up C Button.',
                buttons: ['cup'],
                with: ['R'],
            },
        ],
        notes: [
            'One tap crouches. Tap again to sink lower still: low gaps open up, and some guns hold steadier.',
        ],
    },
    {
        id: 'functions',
        title: 'Weapon functions',
        summary: 'Nearly every weapon has a second function. Hold B to switch.',
        rows: [
            { label: 'Unarmed', detail: 'Disarm: take the gun from an enemy’s hands.' },
            { label: 'Falcon 2', detail: 'Pistol whip.' },
            { label: 'DY357 Magnum', detail: 'Pistol whip.' },
            { label: 'Phoenix', detail: 'Explosive shells.' },
            { label: 'Mauler', detail: 'A charged shot that hits much harder.' },
            { label: 'CMP150', detail: 'Follow lock-on, which tracks a target, cloaked ones too.' },
            { label: 'Cyclone', detail: 'Magazine discharge: empties the clip in one burst.' },
            { label: 'Callisto NTG', detail: 'High-impact shells.' },
            { label: 'RC-P120', detail: 'A cloaking device.' },
            { label: 'Dragon', detail: 'Turns the gun into a proximity mine.' },
            { label: 'K7 Avenger', detail: 'A threat detector for mines and sentry guns.' },
            { label: 'Laptop Gun', detail: 'Sets itself up as a sentry gun.' },
            { label: 'Shotgun', detail: 'A double blast.' },
            { label: 'Devastator', detail: 'Rounds that cling to a wall and then blow up.' },
            { label: 'Reaper', detail: 'A grinder for when the ammo runs out.' },
        ],
    },
    {
        id: 'shields',
        title: 'Shields',
        summary: 'A shield soaks up damage before your health does.',
        notes: ['Shields lie hidden around the missions, and you pick them up like items.'],
    },
    {
        id: 'objectives-difficulty',
        title: 'Objectives and difficulty',
        summary: 'Harder settings add objectives and tougher enemies.',
        notes: [
            'Each mission has three settings, easiest first: Agent, Special Agent, Perfect Agent.',
            'The higher you go, the more objectives each mission asks for, and the better the guards shoot.',
            'If you fail a required objective, you have to start the mission again.',
        ],
    },
];

export const PD_ENEMIES: readonly PdMet[] = [
    {
        id: 'datadyne-guards',
        title: 'dataDyne guards',
        summary: 'The company’s security men, found in all of its buildings.',
        where: 'From the first mission on.',
        notes: ['If one spots you, he can set off the alarm, so take him out quietly.'],
        metIn: null,
    },
    {
        id: 'bodyguards',
        title: 'Cassandra’s bodyguards',
        summary: 'Her own guard, who make their last stand on the top floor.',
        where: 'On the top floors of dataDyne’s tower, in dataDyne Central: Extraction.',
        metIn: 'extraction',
    },
    {
        id: 'area51-guards',
        title: 'Area 51 guards',
        summary: 'The base’s security, spread through hangars, labs and corridors.',
        where: 'Area 51: Infiltration, and the missions that follow there.',
        notes: ['Some staff carry key cards that the lifts and labs require.'],
        metIn: 'infiltration',
    },
    {
        id: 'interceptors',
        title: 'Robot interceptors',
        summary: 'Flying combat robots; best destroyed before they take off.',
        where: 'On the ground near the helipad and hangar in Area 51: Infiltration.',
        metIn: 'infiltration',
    },
    {
        id: 'nsa-men',
        title: 'Trent’s NSA men',
        summary: 'Government agents who serve the conspiracy.',
        where: 'Air Base: Espionage, and the two missions after it.',
        metIn: 'air_base',
    },
    {
        id: 'skedar',
        title: 'Skedar warriors',
        summary: 'dataDyne’s hidden backers, and the real enemy behind the plot.',
        where: 'Crash Site: Confrontation, and from there on.',
        notes: ['Mr. Blonde’s human face is a disguise worn by one of their kind.'],
        metIn: 'crash_site',
    },
    {
        id: 'skedar-leader',
        title: 'The Skedar leader',
        summary: 'The chief the whole Skedar war answers to.',
        where: 'Skedar Ruins: Battle Shrine.',
        notes: ['Killing him is the mission’s last objective.'],
        metIn: 'skedar_ruins',
    },
];
