/*
 * Perfect Dark spoiler-safe 3-tier hint graph: one gated node per objective (tiers escalate from
 * a nudge to the full walkthrough). Ported from the retired tools/build-pd-hints.py.
 *
 * Every fact here is checked against the mission briefings (as the LP Archive's Perfect Dark Let's
 * Play shows them) and the Perfect Dark mission guides at perfectdark.retropixel.net, and is
 * written in our own words: no hint quotes an objective label, a briefing or dialogue
 * (hints.labels.test.ts). Where no source settles a detail, the hint stays vague.
 */
import { node, type HintNode } from '../hint-node.js';

export const HINTS: readonly HintNode[] = [
    /* --- HUB: Carrington Institute --- */
    node('ci-hub-explore', 'ci_training', [
        "Explore the Institute: its training rooms teach you the weapons and gadgets you'll carry on missions.",
        'The Firing Range trains weapons, the Device Lab teaches each gadget, and the holo-training room runs combat simulations.',
        'Visit the Firing Range, the Device Lab and the holo-training room in turn; a gadget is easier to use in the field once its device training is done.',
    ]),

    /* --- 1.1 dataDyne Central: Defection --- */
    node(
        'defection-obj0-internal-hub',
        'defection',
        [
            'The hub that runs the cameras is on one of the top floors, close to where you land. An ECM Mine only jams it when stuck onto it, and only for about a minute.',
            'From the roof door, go down the ramp. At the bottom, the hub is on the wall to your left: throw an ECM Mine onto it.',
            'Shoot the camera by the roof door before you drop in, and the cameras inside the room; then go down the ramp and stick an ECM Mine on the hub on the left-hand wall.',
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'defection-obj1-necklace',
        'defection',
        [
            "The access key on Cassandra's necklace only works while she is alive — knock her out rather than kill her.",
            "Clear the guards on Cassandra's floor, then go into her office unarmed (or pistol-whip) and knock her out. Leave her secretary alive too.",
            'On Perfect Agent her door is locked: press the button on the desk near it. Then knock Cassandra out without killing her and pick up the necklace she drops.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'defection-obj2-download',
        'defection',
        [
            "The executive who runs Dr. Caroll's project is meeting two floors below where you start. Let him lead you to his office instead of shooting him.",
            'Wait for the phone call, then get close to him without firing: Joanna makes him take you upstairs and log in to his computer.',
            'Once he has logged in, knock him out and use the Data Uplink on his terminal until the download finishes.',
        ],
        { objInc: ['obj_2'], minDiff: 'perfect_agent' },
    ),
    node(
        'defection-obj3-ext-comms',
        'defection',
        [
            'Your second ECM Mine is for the comms gear in the security room down at the foot of the tower.',
            'Ride a lift down to the ground floor, cross the foyer and take the stairs down; the security room is behind the right-hand door.',
            'Clear the guards in the security room, then stick your second ECM Mine on the hub low on the left-hand wall.',
        ],
        { objInc: ['obj_3'], minDiff: 'special_agent' },
    ),
    node(
        'defection-obj4-lab-agent',
        'defection',
        [
            'The hidden lift down to the lab is somewhere on the foyer level, at the bottom of the tower.',
            "Take the stairs down to Cassandra's floor and ride a lift to the ground floor.",
            'On the ground floor, go left through a door, past the guards in the room beyond, then turn right: a section of wall slides open onto the lab lift on the right.',
        ],
        { objInc: ['obj_4'], diffs: ['agent'] },
    ),
    node(
        'defection-obj5-lab-sapa',
        'defection',
        [
            'Once your upper-floor work is done, head for the foyer level: the hidden lift to the lab is down there.',
            'From the foyer, go through the door in the corner and clear the guards beyond it.',
            'Past those guards a wall panel slides aside; the lab lift is behind it, on the right.',
        ],
        { objInc: ['obj_5'], minDiff: 'special_agent' },
    ),

    /* --- 1.2 dataDyne Research: Investigation --- */
    node(
        'investigation-obj0-isotope',
        'investigation',
        [
            "Don't walk up to the isotope yourself: the CamSpy can fly in and photograph it.",
            'Fight through to the isotope room, then launch the CamSpy at its door and fly it in.',
            'Hover the CamSpy up to the isotope and take a picture with it.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'investigation-obj1-robots',
        'investigation',
        [
            "The cleaning robots can switch off the lab's defences for you, but they have to be set going first.",
            'Follow a cleaning robot to the hidden wall panel it opens. Below, break the glass over the hole in the big room and drop down.',
            'Down there, use the large terminal behind the idle robot, then the second terminal along the left-hand corridor. Later, stay right next to the robot as it passes through the laser corridor.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'investigation-obj2-experiments',
        'investigation',
        [
            'Shutting the experiments down yourself risks the alarm; get the scientists to do it, and keep them alive.',
            'There are three experiments, each with a scientist. Clear the guards near each one, then have the scientist switch his experiment off.',
            'The third scientist, behind a large door, goes for the alarm: knock him out first, then try the terminals in his room until the experiment stops.',
        ],
        { objInc: ['obj_2'], minDiff: 'special_agent' },
    ),
    node(
        'investigation-obj3-tech',
        'investigation',
        [
            'Three prototype projects are nearly finished in these labs; pick up each one as you go.',
            'Check the tables in the side rooms and labs you pass rather than rushing for the final sector.',
            'One prototype is the experimental shield, lying on a table in a small lab at the end of a corridor.',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'investigation-obj4-caroll',
        'investigation',
        [
            'Dr. Caroll is held in sector four, the final lab sector,, past the systems that keep intruders out.',
            'Get through the laser corridor, then hack the terminal beside the locked door with the Data Uplink to open it.',
            'Beyond the uplink door, clear the guards, then deal with the sentry guns covering the last door and open it.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 1.3 dataDyne Central: Extraction --- */
    node(
        'extraction-obj0-foyer',
        'extraction',
        [
            "The lights are out when you start, but they won't stay out — move fast with Night Vision on.",
            'Use Night Vision to clear the guards in the foyer, then call a lift.',
            'Take the left-hand lift; switch Night Vision off before the power returns.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'extraction-obj1-office-lift',
        'extraction',
        [
            'Someone shut down the lift you need from a computer on the lowest office floor; switch it back on there.',
            'Clear the guards in the office next to the locked doors to the lifts.',
            'Use the desk terminal in that office; the lift starts working again.',
        ],
        { objInc: ['obj_1'], minDiff: 'perfect_agent' },
    ),
    node(
        'extraction-obj2-hovercopter',
        'extraction',
        [
            "A dataDyne gunship circles the tower; you'll need something heavier than a gun to bring it down.",
            "Find the Rocket Launcher (on Cassandra's floor on Special Agent; in the foyer security room on Perfect Agent).",
            'Shoot out a window, wait for the gunship to line up outside it, and fire a rocket straight at it.',
        ],
        { objInc: ['obj_2'], minDiff: 'special_agent' },
    ),
    node(
        'extraction-obj3-bodyguards',
        'extraction',
        [
            "Cassandra's bodyguards block the way to the helipad; expect a fight on the upper floors and the roof.",
            'They carry shotguns and hide behind desks and barricades. On the roof the lights go out and they open fire.',
            'On the roof, shoot the guard by the light switch and use the switch to throw the others off; clear any left on the upper floors too.',
        ],
        { objInc: ['obj_3'] },
    ),
    node(
        'extraction-obj4-helipad',
        'extraction',
        [
            'Your ride is waiting at the very top of the building. Bring Dr. Caroll.',
            'Go through the door to the roof and up the ramps.',
            'Follow the ramps up onto the helipad once the bodyguards are down; lead Dr. Caroll up when the way is clear.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 2.1 Carrington Villa: Hostage One --- */
    node(
        'villa-obj0-negotiator',
        'villa',
        [
            'Move at once: two dataDyne soldiers are about to shoot the negotiator.',
            'The soldiers are down on the pier. Get to the cliff edge as soon as you start.',
            'From the cliff edge, zoom in with the Sniper Rifle and drop both soldiers on the pier before they fire.',
        ],
        { objInc: ['obj_0'], diffs: ['agent', 'special_agent'] },
    ),
    node(
        'villa-obj1-snipers',
        'villa',
        [
            "The villa's roofs, walls and the rocks around it hide several snipers.",
            'Check the roofs, the front entrance, the far wall and the rocky tunnels behind the observatory.',
            'Clear the tunnels first, then use a scope from the stairs facing the villa to pick off the roof snipers; step back from the villa to spot the last one.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'villa-obj2-wind-gen',
        'villa',
        [
            'The power was switched off from below the villa; restore it to open the way to the lower basement.',
            'Behind the kitchen, take the stairs and the brown door in the left-hand wall down to the basement.',
            'In the room with two generators, clear the guards and use both switches; then clear the guards at the wind generator and use the switch on its side.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'villa-obj3-hackers',
        'villa',
        [
            'dataDyne hackers are using terminals inside the villa to reach Institute files. Stop them quickly, and leave the terminals in one piece.',
            'There are three: one in a small room off the dining-room corridor, two in a large room upstairs.',
            'For the pair, go up the main entrance stairs and through the opening on the left. Take the hackers out without shooting the terminals.',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'villa-obj4-capture-guard',
        'villa',
        [
            'The Institute wants one of the dataDyne soldiers alive for questioning.',
            'Any guard will do, at any point in the mission: knock him out rather than kill him.',
            'Get close to a lone guard, disarm or punch him, and keep hitting him until he falls unconscious.',
        ],
        { objInc: ['obj_4'], minDiff: 'perfect_agent' },
    ),
    node(
        'villa-obj5-carrington',
        'villa',
        [
            'Once the power is back, Daniel Carrington is held somewhere below the villa.',
            'From the wind generator, take the stairs opposite it down to the wine cellars.',
            'Clear the cellars and the corridor beyond; the last guard drops a key card that opens the door to Carrington.',
        ],
        { objInc: ['obj_5'] },
    ),

    /* --- 3.1 Chicago: Stealth (Flag-Gated) --- */
    node(
        'chicago-obj0-drop-point',
        'chicago',
        [
            'The recon team hid an equipment case for you down in the storm drains.',
            'Slip through the gap in the fence by the dumpster on the main road and go down into the empty drain.',
            'Follow the drain right, crouch under the low opening and keep going until you reach the grate: the briefcases lie under it.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'chicago-obj1-limo-need-gear',
        'chicago',
        [
            "You don't have the tracking bug for the limousine yet — retrieve your drop-point briefcase first.",
            'The Tracer Bug is in the drop-point equipment; pick it up before you go near the limousine.',
            'Collect the drop-point briefcases in the storm drain first, and be quick: the limousine leaves after about two minutes.',
        ],
        { objInc: ['obj_1', 'obj_0'], minDiff: 'perfect_agent', excInv: ['tracer_bug'] },
    ),
    node(
        'chicago-obj1-limo-place',
        'chicago',
        [
            'The black limousine on the main street leaves about two minutes in; bug it before then.',
            "Don't let the civilian near the limousine see you throw the bug.",
            'Throw the Tracer Bug at the front of the limousine while no one is looking; an open drain cover beneath it is another way to reach it.',
        ],
        {
            objInc: ['obj_1'],
            minDiff: 'perfect_agent',
            reqInv: ['tracer_bug'],
            excFlags: ['tracerbug_placed'],
        },
    ),
    node(
        'chicago-obj2-escape-mine',
        'chicago',
        [
            "An old fire escape at the back of the G5 Building is your way out later: prepare it now, but don't set it off.",
            'Go through the tunnel into the alley behind the building and clear the guards on the stairway.',
            'Stick the Remote Mine on a blocked-up door on the fire escape (the lower one is the easier exit later) and leave it undetonated.',
        ],
        {
            objInc: ['obj_2'],
            minDiff: 'special_agent',
            reqInv: ['remote_mine'],
            excFlags: ['mine_placed'],
        },
    ),
    node(
        'chicago-obj3-diversion-reprogram',
        'chicago',
        [
            'The guards at the G5 entrance need a reason to leave. The cab parked nearby has an autopilot you can tamper with.',
            'Reach the cab from below: follow the drain with running water through the small wall opening and open the red grate above.',
            "Keep out of the security robot's sight, then use the Reprogrammer on the cab.",
        ],
        {
            objInc: ['obj_3'],
            /* the game's Reprogrammer is the Data Uplink, renamed by Chicago's setup file */
            reqInv: ['data_uplink'],
            excFlags: ['taxi_reprogrammed', 'diversion_created'],
        },
    ),
    node(
        'chicago-obj3-diversion-wait',
        'chicago',
        [
            'The cab is reprogrammed; let it do its work.',
            "Stay out of the security robot's way while the cab drives off on its own.",
            'The cab crashes nearby and the guards from the G5 entrance go to look; that is your chance.',
        ],
        { objInc: ['obj_3'], reqFlags: ['taxi_reprogrammed'], excFlags: ['diversion_created'] },
    ),
    node(
        'chicago-obj4-enter-g5',
        'chicago',
        [
            'With the guards drawn off, head for the G5 car park entrance — and harm no civilians.',
            'One guard controls a panel that locks the lift; stop him before he uses it.',
            'Enter by the right-hand opening at the car park entrance; the panel guard is just around the left-hand corner. Then take the car park lift.',
        ],
        { objInc: ['obj_4'], reqFlags: ['diversion_created'], excFlags: ['in_elevator'] },
    ),

    /* --- 3.2 G5 Building: Reconnaissance --- */
    node(
        'g5-obj0-damping',
        'g5_building',
        [
            "Something in the building's car park blocks the CamSpy's transmissions; switch it off.",
            'Go down the stairs past a guard to a small room with the generator straight ahead. Guards hide in there, one behind a pillar.',
            "Clear the guards and use the generator's console. Don't shoot the generator or the computers around it: that fails the mission.",
        ],
        { objInc: ['obj_0'], minDiff: 'perfect_agent' },
    ),
    node(
        'g5-obj1-lasers',
        'g5_building',
        [
            'Laser grids guard the route to the meeting room; their controls are in a room of their own.',
            'Find the laser control room behind a locked door, reached through the openings off the catwalk.',
            'Quietly take out the guards inside, then flip the small wall switches off one by one — every one except the alarm.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'g5-obj2-meeting',
        'g5_building',
        [
            "Don't walk into the meeting yourself: the CamSpy can record it unseen.",
            'There is a hole in a wall that the CamSpy fits through, beyond the locked door off the catwalk.',
            'Park the CamSpy at the hole, then fly it in to record the meeting (on Special and Perfect Agent, start the safe first and send it in while the safe works).',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'g5-obj3-safe',
        'g5_building',
        [
            "A backup of Dr. Caroll's personality is kept in a safe in this building.",
            'Plant the Door Decoder on the keypad on the right-hand wall of the safe room. It takes about fifty seconds.',
            'Hold off the guards that keep coming while the decoder works, then take the disk from the shelf in the safe.',
        ],
        { objInc: ['obj_3'] },
    ),
    node(
        'g5-obj4-exit',
        'g5_building',
        [
            'Remember the door you mined in Chicago? That is your way out.',
            'Set off the Remote Mine to blow the blocked-up door open.',
            'Head for the hole the mine made: out of the safe room if you mined the lower door, up the stairwell if it was the upper one, then out onto the fire escape.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 4.1 Area 51: Infiltration --- */
    node(
        'infil-obj0-radar',
        'infiltration',
        [
            'The radar has to be destroyed with explosives, and its control unit is underground.',
            'Grenade the turrets on the radar walls and open the gate from the guard tower; the radar bunker is entered from the surface.',
            'Climb down into the bunker, plant explosives on the control console, then get back up the ladder before they go off.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'infil-obj1-comms',
        'infiltration',
        [
            'Your link to the Institute dies underground unless you bug the dish outside, close to the entrance on foot.',
            'The antenna stands outside the base, past the tunnel and the guard tower. A button on its side lowers it.',
            'Lower the antenna with its side button, then throw the Comms Rider onto the dish.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'infil-obj2-interceptors',
        'infiltration',
        [
            "The robot interceptors sit on the ground; there are more than the Institute's satellite photo showed.",
            'Look on the helipad within the base, and in the wall alcoves next to the antenna.',
            'Three in all: one on the helipad by the technician and two in the wall alcoves (the third alcove holds a hoverbike). Each takes about a full clip.',
        ],
        { objInc: ['obj_2'], minDiff: 'perfect_agent' },
    ),
    node(
        'infil-obj3-lift',
        'infiltration',
        [
            'The hangar lift needs a key card, and a maintenance technician has one.',
            "Knock the technician out (don't kill him) and take his key card.",
            'Call the lift up with the switch by the hangar doors, deal with any guards riding it, and take it down.',
        ],
        { objInc: ['obj_3'] },
    ),
    node(
        'infil-obj4-spy',
        'infiltration',
        [
            'The Institute spy is dressed as a guard somewhere on the two main hangar levels — check before you shoot.',
            'He is behind a door beneath the ramp, toward the back of the lower hangar.',
            'In the lower hangar, jump off the walkway where it has no railing, run to the door beneath and push past the guards coming out.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 4.2 Area 51: Rescue --- */
    node(
        'rescue-obj0-records',
        'rescue',
        [
            'The research database sits behind a locked door where the main corridor ends. It needs a virus first, then destroying.',
            'Go up the sloping corridor, deal with the guards and the turret at the locked door, and hack the console inside with the Data Uplink.',
            'The virus makes doors misbehave. Then go back down the sloping corridor, clear the right-hand door and destroy the records console.',
        ],
        { objInc: ['obj_0'], minDiff: 'perfect_agent' },
    ),
    node(
        'rescue-obj1-evidence',
        'rescue',
        [
            "Find the cold-storage room and confirm the fate of the craft's other passengers.",
            'In the cryo room, a switch on the left-hand wall raises a pod.',
            'Raise the pod, then scan the body inside with the X-Ray Scanner until the objective completes. Be quick: there is a time limit.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'rescue-obj2-disguise',
        'rescue',
        [
            "You'll get further looking like a lab technician — but the disguise won't last long, so move fast once it's on.",
            'Knock out the technician in the shower area to get the uniform (on Agent, a technician drops it once the Dragon blows a wall open). On Perfect Agent it is in one of the lockers: the X-Ray Scanner finds it.',
            'Put the uniform on from your inventory and switch to unarmed; the guard at the autopsy lab door then lets you in.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'rescue-obj3-autopsy',
        'rescue',
        [
            'The autopsy lab only opens to the right key card, and not every card works.',
            'In your disguise, get past the door guard, then deal with the technicians inside.',
            'Knock out the technicians; the one in the glassed-off area carries the key card you need.',
        ],
        { objInc: ['obj_3'] },
    ),
    node(
        'rescue-obj4-survivor',
        'rescue',
        [
            'The survivor is in the glassed-off autopsy chamber, and time is short once you are spotted.',
            'Once the disguise fails, clear the guards and technicians in the outer lab with explosives.',
            'The last guard drops a key card: use it on the glassed-off chamber to reach the survivor.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 4.3 Area 51: Escape --- */
    node(
        'escape-obj0-medpack',
        'escape',
        [
            "A Maian medical device can wake Elvis safely; it was taken from the wreck to Area 51's labs.",
            'Look across the canyon bridge, in a room with barrels.',
            'The medpack is on top of the barrels in a room past the canyon bridge.',
        ],
        { objInc: ['obj_0'], minDiff: 'perfect_agent' },
    ),
    node(
        'escape-obj1-spy',
        'escape',
        [
            "Jonathan's cover is blown and the patrols are after him: reach him first.",
            'He is past the canyon bridge (in an alcove on Agent; in the mainframe room on harder settings).',
            'On Special and Perfect Agent, blow open the alcove window, use the console beyond and carry on to the mainframe room; Jonathan is in its left-hand corner.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'escape-obj2-hangar',
        'escape',
        [
            'Jonathan can get you into the secret hangar; your job is to keep the guards off him.',
            'Take him back to the barrel room; he works on the wall opposite the door.',
            'Cover him while he works; when he moves to a corner, back off: the wall blows open into the hangar.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'escape-obj3-revive',
        'escape',
        [
            'Elvis is still out cold on his stretcher; wake him before you try to leave.',
            'Find Elvis (in the containment lab on Perfect Agent) and use the medpack on him.',
            'Stand at the stretcher and hold the medpack on him for about twenty seconds, holding off guards, until it finishes.',
        ],
        { objInc: ['obj_3'], minDiff: 'special_agent' },
    ),
    node(
        'escape-obj4-escape',
        'escape',
        [
            "The Maian saucer can't get out until the hangar doors open.",
            'Get Elvis and Jonathan to the saucer; the hangar door controls are on the balcony above.',
            'Activate both balcony consoles. If Jonathan goes to the saucer too, you leave on the hoverbike through the base instead.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 5.1 Air Base: Espionage --- */
    node(
        'airbase-obj0-disguise',
        'air_base',
        [
            "The stewardess arriving by cable car carries her uniform in her bag. She and her escort aren't part of the plot: don't kill them.",
            'They are in the cave beyond the base entrance. Knock out the stewardess and both escorts.',
            'Pick up the uniform she drops, put it on, switch to unarmed and talk to the secretary at the main entrance.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'airbase-obj1-checkin',
        'air_base',
        [
            "Don't walk around with your gear: put it in a case and send it on to the plane.",
            'The suitcase is behind the table in the meeting room on the top floor. Deal with the two office workers before they run.',
            'Go down the escalator to the luggage rail, stand on its little platform, select the suitcase and drop it on the rail.',
        ],
        { objInc: ['obj_1'], minDiff: 'special_agent' },
    ),
    node(
        'airbase-obj2-security',
        'air_base',
        [
            'The disguise fools people, not the scanner that checks your luggage. Stop it raising the alarm.',
            'Go through the security hallway and the large room beyond, then up the staircase to a room with a console.',
            'Disarm the dark-uniformed guard there, knock out the other one and use the console.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'airbase-obj3-flightplans',
        'air_base',
        [
            "Air Force One's planned route is locked in a safe somewhere in the base.",
            'Take the brown door beside the security hallway, on its right, and work through the offices.',
            'Get into the safe room (a broken window is one way in), press the switch in the corner to open the safe, and take the black briefcase.',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'airbase-obj4-board',
        'air_base',
        [
            'The plane will not wait for you; a lift goes down to its hangar.',
            'Ride the lift down from the far end of that hallway, then shoot the wall console that runs the hangar lasers.',
            'Cross the hangar between laser blinks and climb the ladder by the front landing gear (on Agent you can also take the shuttle over the walkways).',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 5.2 Air Force One: Antiterrorism --- */
    node(
        'af1-obj0-equipment',
        'air_force_one',
        [
            'Your checked luggage is in the cargo area at the bottom of the plane.',
            'A technician in the room next to the cargo area carries a key card. Knock him out and take it.',
            'Use the switch by the crate to raise the cargo platform in the fenced area, then grab the suitcase on it.',
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'af1-obj1-find-president',
        'air_force_one',
        [
            "Find the President's office before Trent does. The Presidential security staff are not enemies.",
            'Through the kitchen, a food chute leads up to the middle level.',
            'Climb the chute, go through the door ahead and up the big staircase, then turn left and follow the wall to his room.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'af1-obj2-pod',
        'air_force_one',
        [
            'The escape capsule is on the lowest deck. Keep the President out of harm on the way.',
            'Lead him back down to the food chute room and through the passenger areas, where Trent and his men are.',
            'Go through the door Trent runs through, take the trapdoor and the ladder down, clear the capsule room and let him in.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'af1-obj3-flightpath',
        'air_force_one',
        [
            'The flight crew may be in danger: check on them in the cockpit.',
            'Clear the guards in the control room and the cockpit early, and the pilots take care of the plane.',
            'If the pilots are dead, press the autopilot button on the cockpit console.',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'af1-obj4-ufo',
        'air_force_one',
        [
            'An alien craft has clamped a tube onto the plane. A mine in the connector frees it.',
            'The tube joins the plane near the food chute room and the first passenger area.',
            'Toss the Timed Mine into the tube and stay clear until it blows.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 5.3 Crash Site: Confrontation --- */
    node(
        'crash-obj0-scanner',
        'crash_site',
        [
            "A device that tracks the President's health came down with the wreckage. You'll want it.",
            'It is a suitcase in the snow near the cockpit of the crashed Air Force One.',
            'Snipe the guard watching the plane from the hillside (his Sniper Rifle is useful), then pick up the suitcase by the cockpit.',
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'crash-obj1-beacon',
        'crash_site',
        [
            'The escape pod has a beacon that will bring rescuers faster.',
            'The pod lies in a clearing, watched by two guards with their backs to you.',
            'Knock out both guards, then use the beacon at the side of the pod.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'crash-obj2-jammer',
        'crash_site',
        [
            'The jamming comes from one of the crashed craft, not a device on the ground.',
            'It is the alien ship, reached through a tunnel and guarded by two gun turrets.',
            'Destroy the turrets from inside the tunnel, plant Remote Mines on the ship either side of its cockpit, and detonate them from cover.',
        ],
        { objInc: ['obj_2'], minDiff: 'perfect_agent' },
    ),
    node(
        'crash-obj3-clone',
        'crash_site',
        [
            'There are two Presidents out here, and one is a fake. The medical scanner shows both.',
            'The fake wears no jacket. He is in a cavern under a large hole in a clearing, guarded.',
            'Throw a Remote Mine down the hole and detonate it, or shoot him from the edge above.',
        ],
        { objInc: ['obj_3'] },
    ),
    node(
        'crash-obj4-rescue-pres',
        'crash_site',
        [
            'The real President is in danger in the caves. Keeping him alive is what matters most.',
            'He is in a large cavern with guard robots, and Trent is trying to kill him.',
            "Destroy the guard robots, disarm Trent, then lead the President through the tunnel to Elvis's crashed saucer.",
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 6.1 Pelagic II: Exploration (facts from the briefing only) --- */
    node(
        'pelagic-obj0-power',
        'pelagic_ii',
        [
            "Cutting the ship's main power helps push it off station.",
            'The switches are on the power core, and only some of them are live.',
            'Use the X-Ray Scanner on the power core to find the live switches, and turn them off.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'pelagic-obj1-labs',
        'pelagic_ii',
        [
            'The Institute wants the research and the people doing it, alive.',
            'The labs are on the science deck.',
            'Secure the science-deck labs, stunning the scientists and technicians rather than killing them.',
        ],
        { objInc: ['obj_1'], minDiff: 'perfect_agent' },
    ),
    node(
        'pelagic-obj2-gps',
        'pelagic_ii',
        [
            'The ship holds its position with two systems; switching off just one is not enough.',
            'Find and switch off both the GPS and the autopilot.',
            'Shut down both the GPS and the autopilot, and avoid hurting the civilian crew while you do.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'pelagic-obj3-moonpool',
        'pelagic_ii',
        [
            'The deep submersible has to be called back for you and Elvis.',
            'You call it back from the sub hangar.',
            'Find the sub hangar and use its controls to bring the submersible back to the Moon Pool.',
        ],
        { objInc: ['obj_3'], minDiff: 'special_agent' },
    ),
    node(
        'pelagic-obj4-elvis',
        'pelagic_ii',
        [
            "Elvis is aboard; you'll need him for the dive.",
            'Find Elvis, then head back to the Moon Pool with him.',
            'Meet up with Elvis and get both of you to the Moon Pool for the dive to the seabed.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 6.2 Deep Sea: Nullify Threat --- */
    node(
        'deepsea-obj0-portals',
        'deep_sea',
        [
            "The Cetan ship's teleportals are the way into parts you can't otherwise reach. Elvis can bring them back.",
            'Get Elvis to the teleportal control room and clear its guards; he does the rest.',
            'Watch for cloaked guards on the way, and shoot the lantern-shaped locks to open sealed doors.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'deepsea-obj1-megaweapon',
        'deep_sea',
        [
            'The megaweapon can be crippled. On easier settings Elvis does it at a console; on Perfect Agent you destroy its power nodes yourself.',
            'Through the teleportals, guard Elvis at the console while small Skedar attack from the walls.',
            'On Perfect Agent, shoot out the pillars around the circular room and in the other rooms, including a hidden one; the FarSight reaches the ones you cannot.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'deepsea-obj2-control',
        'deep_sea',
        [
            'Clear the room where Dr. Caroll is held, so his backup can be restored in peace.',
            'Take the teleportal to the control room; Dr. Caroll is in the room beside it.',
            'Two Mr Blondes with K7s guard him. Take them out with Elvis covering you.',
        ],
        { objInc: ['obj_2'], minDiff: 'special_agent' },
    ),
    node(
        'deepsea-obj3-caroll',
        'deep_sea',
        [
            'The backup you took from the G5 safe can bring the real Dr. Caroll back.',
            'Find Dr. Caroll by the control room.',
            "Select Dr. Caroll's backup in your inventory and walk up to him.",
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'deepsea-obj4-escape',
        'deep_sea',
        [
            'The ship is going down: get to the docking bay and the submersible.',
            'You have about a minute. Head back the way you came, up the ramp and past the dead Skedar.',
            'Run past the remaining guards and through the big doors back into the cavern.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 7.1 Carrington Institute: Defense --- */
    node(
        'defense-obj0-autoguns',
        'defense',
        [
            "The Institute's automatic guns are switched off; their control panels can bring them back.",
            'There are three turrets, each with a wall switch, in the maze of storage corridors and the mainframe room.',
            'In the storage maze, one switch sits at the first right-hand opening and one beside the next turret; the third is on the left-hand wall of the big mainframe room.',
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'defense-obj1-hostages',
        'defense',
        [
            'Institute staff are held hostage in the labs on the upper floors. Get to them fast.',
            'Check the holo-training room, the Device Lab, the Firing Range and Hacker Central.',
            'Burst into each room and take out the captors before they shoot; Grimshaw drops a Devastator if every hostage lives.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'defense-obj2-weapon',
        'defense',
        [
            "A prototype gun that can cloak its user is in the weapons lab; don't leave it for the attackers.",
            'It is behind glass in the Firing Range.',
            'Use the Firing Range terminal to break the glass, then take the RC-P120 from the wall.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'defense-obj3-info',
        'defense',
        [
            "Carrington's office has a safe holding something the enemy must not get.",
            'The small grey safe is on the back wall of his office. The Laser cuts through it.',
            'Open the safe with the Laser and destroy what is inside (an explosive grenade into the corner also works).',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'defense-obj4-bomb',
        'defense',
        [
            'The Skedar craft parked on the landing pad carries a bomb. The Data Uplink can send the craft away.',
            'Fight down to the hangar and out onto the pad where the Skedar ship sits.',
            'Stand close to the ship with the Data Uplink and wait for the hack to finish; the ship flies off before the bomb goes off.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 8.1 Attack Ship: Covert Assault --- */
    node(
        'ship-obj0-shields',
        'attack_ship',
        [
            'You start in a cell with only a knife. Drop the shields so Elvis can dock.',
            'The shield controls are in a room by the lift above the main hangar. Take a Mauler from the first Skedar you kill.',
            'Kill the Skedar behind the lift with the knife, take its Mauler, and destroy the three consoles with charged shots.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'ship-obj1-hangar',
        'attack_ship',
        [
            'The hangar doors were locked from the bridge, but there are local controls overlooking the hangar.',
            'Take the lift to the hangar control room.',
            'Deal with the Skedar there and use the left of the two consoles by the window.',
        ],
        { objInc: ['obj_1'], minDiff: 'perfect_agent' },
    ),
    node(
        'ship-obj2-nav',
        'attack_ship',
        [
            'Elvis needs the star map to learn where the ship is headed.',
            'After the hangar fight, take the left lift up and clear the rooms beyond.',
            'In the star map room, kill the Skedar and keep Elvis alive while he works the console.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'ship-obj3-engines',
        'attack_ship',
        [
            'Damage the engines so the ship comes to a stop.',
            'The engine core room is at the end of a hallway. Clear its Skedar first.',
            'Shoot the two pylons on the core from a distance, then run back to the main corridor: it blows about ten seconds later.',
        ],
        { objInc: ['obj_3'], minDiff: 'special_agent' },
    ),
    node(
        'ship-obj4-bridge',
        'attack_ship',
        [
            'Take the bridge and the ship is yours.',
            'Ride the lifts up. A large Skedar and two others guard it, and more arrive later.',
            'Kill the large Skedar first, take its double Mauler, then turn to the doors behind the lift and gun down the wave that comes through before it reaches Elvis.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- 9.1 Skedar Ruins: Battle Shrine --- */
    node(
        'ruins-obj0-targets',
        'skedar_ruins',
        [
            'Not every obelisk is part of the shield generator: check before you use a Target Amplifier.',
            'Stand next to each pillar with the R-Tracker on; the right ones show up as targets.',
            'Put a Target Amplifier on each of the three pillars the R-Tracker marks; the other two can be blown up.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'ruins-obj1-bridge',
        'skedar_ruins',
        [
            "You may need to blow your way in; the IR Scanner shows a weak spot in the shrine's wall.",
            'Find the weak wall with the IR Scanner and break it with an explosive shot.',
            'Inside, kill the small Skedar, then push the loose rock onto the floor switch to lower the bridge.',
        ],
        { objInc: ['obj_1'] },
    ),
    node(
        'ruins-obj2-sanctum',
        'skedar_ruins',
        [
            'The way to the Inner Sanctum runs through a maze of tunnels, and the power has to come back on first.',
            'Look for a small altar lit green, under the see-through bridge.',
            'Drop a weapon (a Slayer works) on the altar to restore the power, then cross the bridge.',
        ],
        { objInc: ['obj_2'], minDiff: 'special_agent' },
    ),
    node(
        'ruins-obj3-army',
        'skedar_ruins',
        [
            'Dormant Skedar warriors may be stored here. Wipe them out.',
            'In a large dark room the lights come on and Skedar emerge through green doors on either side.',
            'Hit the doors with explosives (Devastator grenades on the pairs) as the Skedar come out, and pick up the Maulers they drop.',
        ],
        { objInc: ['obj_3'], minDiff: 'perfect_agent' },
    ),
    node(
        'ruins-obj4-leader',
        'skedar_ruins',
        [
            "The Skedar leader's shield shrugs off gunfire; the statue behind him is the weak point.",
            'Wear his shield down with charged Mauler shots. When he kneels, the statue arms are exposed.',
            'Destroy every statue arm except the largest while he kneels, then the last one. Skedar that appear at the platform drop more Mauler ammo.',
        ],
        { objInc: ['obj_4'] },
    ),

    /* --- Special Assignments --- */
    node(
        'mbr-obj0-lift',
        'mbr',
        [
            'You play Mr. Blonde, armed with a Mauler and carrying a BombSpy and a cloak. First job: bomb the lab lift.',
            'From the foyer, dash past the guards to the lab lift.',
            'Select the Skedar Bomb, walk to the back of the lift and plant it on the wall.',
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'mbr-obj1-captain',
        'mbr',
        [
            'The dataDyne Captain is riding a lift.',
            'Take the right-hand foyer lift up and shoot out its glass wall facing the other lift.',
            "When the lifts stop halfway, the Captain's rises alongside yours: shoot him (cloaking makes it easier).",
        ],
        { objInc: ['obj_1'], minDiff: 'perfect_agent' },
    ),
    node(
        'mbr-obj2-cassandra',
        'mbr',
        [
            'Cassandra must reach the helipad alive.',
            'She is behind the desk in her top-floor office. Disarm her when she draws her gun.',
            'Stay close as she heads up the roof stairs and the ramps; kill the two troopers near the outside doors before they can act.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'sos-obj0-experiment',
        'maian_sos',
        [
            'You are Elvis, unarmed and hurt. The body of the Maian ambassador must not be studied.',
            'In the second glass-walled lab, knock both technicians out and take the Psychosis Gun.',
            "Shoot the stretcher holding the ambassador's body from the next room — the blast can hurt you.",
        ],
        { objInc: ['obj_0'], minDiff: 'special_agent' },
    ),
    node(
        'sos-obj1-saucer',
        'maian_sos',
        [
            'Your crashed saucer must not be studied either.',
            'It is in the large hangar past the crate room and the lift.',
            'Put the nearby guards to sleep, then shoot the saucer with the Dragon until it goes up.',
        ],
        { objInc: ['obj_1'], minDiff: 'perfect_agent' },
    ),
    node(
        'sos-obj2-distress',
        'maian_sos',
        [
            'Get a message out to the Carrington Institute.',
            'The communications room is above the large hangar lifts.',
            'Blow open the wall partition, subdue the technicians and use the wall console.',
        ],
        { objInc: ['obj_2'] },
    ),
    node(
        'war-obj-kings',
        'war',
        [
            'You fight as a Maian with three allies, and they must survive. Each Skedar King you kill shuts down the spawns near it.',
            'The first King waits by the generator, near the pillar that turns; later ones are behind the big pillar by the shrine door, in the army room, or in the shrine itself.',
            'Get to each King before he sees you and put a charged Mauler shot into his head. Keep explosives away from your allies, and strafe the rocket-firing third King.',
        ],
        { objInc: ['obj_0'] },
    ),
    node(
        'duel-obj-arena',
        'duel',
        [
            'Use the partition wall in the centre for cover.',
            'Each opponent is tougher than the last. Jonathan hides behind the partition; Trent never misses, but he does not move.',
            'Duck behind the partition at the end nearest your opponent, lean out to line up a shot, then fire. A stunned opponent can be knocked down.',
        ],
        { objInc: ['obj_0'] },
    ),
];
