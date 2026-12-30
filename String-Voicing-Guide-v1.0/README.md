# String Voicing Guide v1.0

A browser-local pizzicato voicing guide for violin, viola, cello. No server-side storage or analysis. The initial voicing is an example; clear it to start from scratch. Click keys to toggle and audition pitches, even when a voicing is rated impossible. Use Space for chord audition. Ctrl+Z/Shift+Ctrl+Z undo/redo; Esc clears. Instrument switching preserves pitch selection. The keyboard scrolls on narrow screens. The score and fingerboard are display-only.

The pitch grid is fixed: treble/bass/alto/tenor are different emphasis masks on one continuous diatonic staff. MIDI 60 is Middle C; the octave-label convention is configurable.

MIDI: click MIDI Connect, authorize access in a supported browser and select device. Latch toggles pitches on Note On; Hold overlays currently pressed MIDI pitches. Note Off (including Note On velocity zero) and All Notes Off release Hold pitches.

Sound: a neutral synthesized pluck is available without an SF2. Load SF2/SF3 in Settings and assign presets to each instrument; one bank active at a time. The bank is stored locally in IndexedDB and may need to be reimported if browser storage is cleared. Pitches are auditioned, not replaced by a generated score. Strum follows the actual low-to-high string order when a string assignment exists.

Evaluation is a conservative approximation: structural impossibility (over four pitch events, no injective string mapping) is distinct from an unverified hand shape. Normal span guidance 6/5/4 semitones (violin/viola/cello), excluding open strings. Relative finger offsets, gap rules, nearest low position, barre and non-adjacent string penalties are heuristics. No thumb-position validation, scordatura, artificial harmonics, unison double stops, timing/transition or player-specific verification. A shape labelled Difficult is tentative and should not be treated as an approved fingering. Fingerboard labels show semitone offsets from open strings.

Third-party assets: SpessaSynth (Apache-2.0), Bravura (SIL OFL); see docs/vendor license files.

Volume: −∞ to +6 dB (0–200% display), default 0 dB and velocity 127.

Deployment: GitHub Pages, main branch, /docs folder. Build-free static site.

Tests: `node --test tests/*.test.mjs`
