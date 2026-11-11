"""Standard level-100 openers, transcribed by hand from The Balance's opener graphics.

Game data has no opener, so these are typed in from https://www.thebalanceffxiv.com/jobs/<role>/<job>/openers/.
Each job: 'img' = the patch printed on the graphic, 'pre' = actions before the pull,
'steps' = (GCD, [oGCDs woven after it]). Names are the English action names; build_openers.py
turns them into the 繁中 skills of site/data/jobs/<ABBR>.json. 'A|B' means either one;
POTION is the stat potion, STEP is any of the dancer's four steps.
"""
P = 'POTION'
PAGE = {'tanks': 'PLD WAR DRK GNB', 'healers': 'WHM SCH AST SGE', 'melee': 'MNK DRG NIN SAM RPR VPR',
        'ranged': 'BRD MCH DNC', 'casters': 'BLM SMN RDM PCT'}
SLUG = {'PLD': 'paladin', 'WAR': 'warrior', 'DRK': 'dark-knight', 'GNB': 'gunbreaker', 'WHM': 'white-mage',
        'SCH': 'scholar', 'AST': 'astrologian', 'SGE': 'sage', 'MNK': 'monk', 'DRG': 'dragoon', 'NIN': 'ninja',
        'SAM': 'samurai', 'RPR': 'reaper', 'VPR': 'viper', 'BRD': 'bard', 'MCH': 'machinist', 'DNC': 'dancer',
        'BLM': 'black-mage', 'SMN': 'summoner', 'RDM': 'red-mage', 'PCT': 'pictomancer'}


def page(abbr):
    role = next(r for r, js in PAGE.items() if abbr in js.split())
    return f'https://www.thebalanceffxiv.com/jobs/{role}/{SLUG[abbr]}/openers/'


OPENERS = {
 'PLD': {'img': '7.0', 'pre': ['Holy Spirit'], 'steps': [
   ('Fast Blade', []), ('Riot Blade', [P]), ('Royal Authority', ['Fight or Flight', 'Imperator']),
   ('Confiteor', ['Circle of Scorn', 'Expiacion']), ('Blade of Faith', ['Intervene']), ('Blade of Truth', ['Intervene']),
   ('Blade of Valor', ['Blade of Honor']), ('Goring Blade', []), ('Atonement', []), ('Supplication', []),
   ('Sepulchre', []), ('Holy Spirit', [])]},
 'DRG': {'img': '7.1', 'pre': [], 'steps': [
   ('True Thrust', []), ('Spiral Blow', ['Lance Charge', P]), ('Chaotic Spring', ['Battle Litany', 'Geirskogul']),
   ('Wheeling Thrust', ['High Jump', 'Life Surge']), ('Drakesbane', ['Dragonfire Dive', 'Nastrond']),
   ('Raiden Thrust', ['Stardiver']), ('Lance Barrage', ['Starcross', 'Life Surge']),
   ('Heavens\' Thrust', ['Rise of the Dragon', 'Mirage Dive']), ('Fang and Claw', []), ('Drakesbane', []),
   ('Raiden Thrust', ['Wyrmwind Thrust'])]},
 'WAR': {'img': '7.2', 'pre': ['Tomahawk', 'Infuriate'], 'steps': [
   ('Heavy Swing', []), ('Maim', []), ('Storm\'s Eye', ['Inner Release', P]), ('Inner Chaos', ['Upheaval', 'Onslaught']),
   ('Fell Cleave', ['Onslaught']), ('Fell Cleave', ['Onslaught']), ('Fell Cleave', ['Primal Wrath', 'Infuriate']),
   ('Primal Rend', []), ('Primal Ruination', []), ('Inner Chaos', []), ('Heavy Swing', []), ('Maim', []),
   ('Storm\'s Path', []), ('Fell Cleave', ['Infuriate']), ('Inner Chaos', [])]},
 'DRK': {'img': '7.2', 'pre': ['The Blackest Night', 'Unmend', P, 'Edge of Shadow'], 'steps': [
   ('Hard Slash', ['Living Shadow']), ('Syphon Strike', []), ('Souleater', ['Delirium']),
   ('Disesteem', ['Salted Earth', 'Edge of Shadow']), ('Scarlet Delirium', ['Shadowbringer', 'Edge of Shadow']),
   ('Comeuppance', ['Carve and Spit', 'Edge of Shadow']), ('Torcleaver', ['Shadowbringer', 'Edge of Shadow']),
   ('Bloodspiller', ['Salt and Darkness'])]},
 'GNB': {'img': '7.4', 'pre': ['Lightning Shot', 'Bloodfest'], 'steps': [
   ('Keen Edge', []), ('Brutal Shell', ['No Mercy', P]), ('Gnashing Fang', ['Jugular Rip', 'Bow Shock']),
   ('Double Down', ['Blasting Zone']), ('Sonic Break', []), ('Savage Claw', ['Abdomen Tear']),
   ('Wicked Talon', ['Eye Gouge']), ('Reign of Beasts', []), ('Noble Blood', []), ('Lion Heart', []),
   ('Solid Barrel', []), ('Gnashing Fang', ['Jugular Rip'])]},
 'WHM': {'img': '7.4', 'pre': ['Glare III', P], 'steps': [
   ('Dia', []), ('Glare III', []), ('Glare III', ['Presence of Mind']), ('Glare IV', ['Assize']),
   ('Afflatus Misery', []), ('Glare IV', []), ('Glare IV', []), ('Glare III', []), ('Glare III', []),
   ('Glare III', []), ('Glare III', []), ('Glare III', []), ('Dia', [])]},
 'SCH': {'img': '7.0', 'pre': ['Broil IV', P], 'steps': [
   ('Biolysis', ['Aetherflow|Dissipation']), ('Broil IV', ['Chain Stratagem']), ('Broil IV', ['Energy Drain']),
   ('Broil IV', ['Energy Drain']), ('Broil IV', ['Energy Drain']), ('Broil IV', ['Aetherflow|Dissipation']),
   ('Broil IV', ['Baneful Impaction']), ('Broil IV', ['Energy Drain']), ('Broil IV', ['Energy Drain']),
   ('Broil IV', ['Energy Drain']), ('Biolysis', [])]},
 'AST': {'img': '7.01', 'pre': ['Earthly Star', 'Fall Malefic', P], 'steps': [
   ('Combust III', ['Lightspeed']), ('Fall Malefic', []), ('Fall Malefic', ['Divination', 'the Balance']),
   ('Fall Malefic', ['Lord of Crowns', 'Umbral Draw']), ('Fall Malefic', ['the Spear', 'Oracle']),
   ('Fall Malefic', []), ('Fall Malefic', []), ('Fall Malefic', []), ('Fall Malefic', []), ('Fall Malefic', []),
   ('Combust III', []), ('Fall Malefic', [])]},
 'SGE': {'img': '7.0', 'pre': ['Eukrasia', P, 'Toxikon II'], 'steps': [
   ('Eukrasian Dosis III', []), ('Dosis III', []), ('Dosis III', []), ('Dosis III', []), ('Phlegma III', ['Psyche']),
   ('Phlegma III', []), ('Dosis III', []), ('Dosis III', []), ('Dosis III', []), ('Dosis III', []),
   ('Eukrasia', []), ('Eukrasian Dosis III', []), ('Dosis III', []), ('Dosis III', []), ('Dosis III', [])]},
 'MNK': {'img': '7.0', 'pre': [], 'steps': [
   ('Dragon Kick', ['Perfect Balance']), ('Twin Snakes', [P]), ('Demolish', ['Brotherhood', 'Riddle of Fire']),
   ('Leaping Opo', ['the Forbidden Chakra', 'Riddle of Wind']), ('Rising Phoenix', []), ('Dragon Kick', []),
   ("Wind's Reply", []), ("Fire's Reply", []), ('Leaping Opo', ['Perfect Balance']), ('Dragon Kick', []),
   ('Leaping Opo', []), ('Dragon Kick', []), ('Elixir Burst', []), ('Leaping Opo', [])]},
 'NIN': {'img': '7.0', 'pre': ['Ten', 'Chi', 'Jin', 'Suiton', 'Kassatsu'], 'steps': [
   ('Spinning Edge', [P]), ('Gust Slash', ['Dokumori', 'Bunshin']), ('Phantom Kamaitachi', []),
   ('Armor Crush', ["Kunai's Bane"]), ('Hyosho Ranryu', ['Dream Within a Dream']), ('Raiton', ['Ten Chi Jin']),
   ('Fuma Shuriken', []), ('Raiton', []), ('Suiton', ['Meisui']), ('Fleeting Raiju', ['Zesho Meppo', 'Tenri Jindo']),
   ('Fleeting Raiju', ['Bhavacakra']), ('Raiton', []), ('Fleeting Raiju', [])]},
 'SAM': {'img': '7.05', 'pre': ['Meikyo Shisui', 'True North'], 'steps': [
   ('Gekko', [P]), ('Kasha', ['Ikishoten']), ('Yukikaze', []), ('Tendo Setsugekka', ['Hissatsu: Senei']),
   ('Tendo Kaeshi Setsugekka', ['Meikyo Shisui']), ('Gekko', ['Zanshin']), ('Higanbana', []),
   ('Ogi Namikiri', ['Shoha']), ('Kaeshi: Namikiri', []), ('Kasha', ['Hissatsu: Shinten']),
   ('Gekko', ['Hissatsu: Gyoten']), ('Gyofu', []), ('Yukikaze', ['Hissatsu: Shinten']), ('Tendo Setsugekka', []),
   ('Tendo Kaeshi Setsugekka', [])]},
 'RPR': {'img': '7.0', 'pre': ['Harpe'], 'steps': [
   ('Shadow of Death', [P]), ('Soul Slice', ['Arcane Circle', 'Gluttony']), ("Executioner's Gibbet", []),
   ("Executioner's Gallows", []), ('Soul Slice', []), ('Plentiful Harvest', ['Enshroud']),
   ('Void Reaping', ['Sacrificium']), ('Cross Reaping', ["Lemure's Slice"]), ('Void Reaping', []),
   ('Cross Reaping', ["Lemure's Slice"]), ('Communio', []), ('Perfectio', ['Unveiled Gibbet']), ('Gibbet', []),
   ('Shadow of Death', []), ('Slice', [])]},
 'VPR': {'img': '7.5', 'pre': ['Slither'], 'steps': [
   ('Steel Fangs|Reaving Fangs', ["Serpent's Ire"]), ("Swiftskin's Sting", []), ('Vicewinder', [P]),
   ("Hunter's Coil", ['Twinfang Bite', 'Twinblood Bite']), ("Swiftskin's Coil", ['Twinblood Bite', 'Twinfang Bite']),
   ('Reawaken', []), ('First Generation', ['First Legacy']), ('Second Generation', ['Second Legacy']),
   ('Third Generation', ['Third Legacy']), ('Fourth Generation', ['Fourth Legacy']), ('Ouroboros', []),
   ('Uncoiled Fury', ['Uncoiled Twinfang', 'Uncoiled Twinblood']), ('Uncoiled Fury', ['Uncoiled Twinfang', 'Uncoiled Twinblood']),
   ('Hindsting Strike|Hindsbane Fang', ['Death Rattle']), ('Vicewinder', []),
   ("Hunter's Coil", ['Twinfang Bite', 'Twinblood Bite']), ("Swiftskin's Coil", ['Twinblood Bite', 'Twinfang Bite'])]},
 'BRD': {'img': '7.0', 'pre': ['Heartbreak Shot'], 'steps': [
   ('Stormbite', ["the Wanderer's Minuet", 'Empyreal Arrow']), ('Caustic Bite', [P, 'Battle Voice']),
   ('Burst Shot', ['Radiant Finale', 'Raging Strikes']), ('Burst Shot', ['Barrage']), ('Refulgent Arrow', ['Sidewinder']),
   ('Radiant Encore', []), ('Resonant Arrow', ['Empyreal Arrow']), ('Refulgent Arrow', []), ('Burst Shot', []),
   ('Iron Jaws', []), ('Burst Shot', ['Pitch Perfect'])]},
 'MCH': {'img': '7.0', 'pre': ['Reassemble', P], 'steps': [
   ('Air Anchor', ['Checkmate', 'Double Check']), ('Drill', ['Barrel Stabilizer']), ('Chain Saw', []),
   ('Excavator', ['Automaton Queen', 'Reassemble']), ('Drill', ['Checkmate', 'Wildfire']),
   ('Full Metal Field', ['Double Check', 'Hypercharge']), ('Blazing Shot', ['Checkmate']), ('Blazing Shot', ['Double Check']),
   ('Blazing Shot', ['Checkmate']), ('Blazing Shot', ['Double Check']), ('Blazing Shot', ['Checkmate']),
   ('Drill', ['Double Check', 'Checkmate']), ('Heated Split Shot', ['Double Check']), ('Heated Slug Shot', []),
   ('Heated Clean Shot', [])]},
 'DNC': {'img': '7.0', 'pre': ['Closed Position', 'Standard Step', 'STEP', 'STEP', 'Peloton', P], 'steps': [
   ('Standard Finish', []), ('Technical Step', []), ('STEP', []), ('STEP', []), ('STEP', []), ('STEP', []),
   ('Technical Finish', ['Devilment']), ('Tillana', ['Flourish']), ('Dance of the Dawn', ['Fan Dance IV']),
   ('Last Dance', ['Fan Dance III']), ('Finishing Move', []), ('Saber Dance|Starfall Dance', [])]},
 'BLM': {'img': '7.2', 'pre': [], 'steps': [
   ('Fire III', []), ('High Thunder', ['Swiftcast', 'Amplifier']), ('Fire IV', [P, 'Ley Lines']),
   ('Fire IV', []), ('Fire IV', []), ('Fire IV', []), ('Fire IV', []), ('Xenoglossy', ['Manafont']),
   ('Fire IV', []), ('Flare Star', []), ('Fire IV', []), ('Fire IV', []), ('High Thunder', []),
   ('Fire IV', []), ('Fire IV', []), ('Fire IV', []), ('Fire IV', []), ('Flare Star', []),
   ('Despair', ['Transpose', 'Triplecast']), ('Blizzard III', []), ('Blizzard IV', []), ('Paradox', ['Transpose']),
   ('Paradox', []), ('Fire III', [])]},
 'PCT': {'img': '7.2', 'pre': ['Rainbow Drip', P, 'Pom Muse', 'Striking Muse'], 'steps': [
   ('Wing Motif', ['Starry Muse']), ('Hammer Stamp', ['Subtractive Palette']), ('Blizzard in Cyan', []),
   ('Stone in Yellow', []), ('Thunder in Magenta', []), ('Comet in Black', ['Winged Muse', 'Mog of the Ages']),
   ('Star Prism', []), ('Hammer Brush', []), ('Polishing Hammer', []), ('Rainbow Drip', []),
   ('Fire in Red', ['Swiftcast']), ('Aero in Green', [])]},
 'RDM': {'img': '7.0', 'pre': ['Veraero III'], 'steps': [
   ('Verthunder III', ['Swiftcast', P]), ('Verthunder III', ['Fleche', 'Acceleration']),
   ('Verthunder III', ['Embolden', 'Manafication']), ('Enchanted Riposte', ['Contre Sixte']),
   ('Enchanted Zwerchhau', ['Engagement']), ('Enchanted Redoublement', ['Corps-a-corps']),
   ('Verholy', ['Vice of Thorns']), ('Scorch', ['Engagement', 'Corps-a-corps']), ('Resolution', ['Prefulgence']),
   ('Grand Impact', ['Acceleration']), ('Verfire', []), ('Grand Impact', []), ('Verthunder III', ['Fleche']),
   ('Veraero III', []), ('Verfire', []), ('Verthunder III', []), ('Verstone', []), ('Veraero III', ['Swiftcast']),
   ('Veraero III', ['Contre Sixte'])]},
 'SMN': {'img': '7.5', 'pre': ['Ruin III'], 'steps': [
   ('Summon Solar Bahamut', [P]), ('Umbral Impulse', ['Searing Light']), ('Umbral Impulse', []),
   ('Umbral Impulse', ['Energy Drain']), ('Umbral Impulse', ['Enkindle Solar Bahamut', 'Necrotize']),
   ('Umbral Impulse', ['Sunflare', 'Necrotize']), ('Umbral Impulse', ['Searing Flash']), ('Summon Titan II', []),
   ('Topaz Rite', ['Mountain Buster']), ('Topaz Rite', ['Mountain Buster']), ('Topaz Rite', ['Mountain Buster']),
   ('Topaz Rite', ['Mountain Buster']), ('Summon Garuda II', ['Swiftcast']), ('Slipstream', [])]},
}
