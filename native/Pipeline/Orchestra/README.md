# Instrument recordings

[Players.m4a](Players.m4a) is a private input to the offline score renderer. The game ships the rendered performances. It can be played and rebuilt offline.

The bank contains 322 extracts from Sam Gossner's [Versilian Studios Chamber Orchestra 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) and [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e). Both collections use CC0 1.0. See the [VSCO 2 CE dedication](LICENSE.txt) and the [VCSL dedication](VCSL-LICENSE.txt). Thanks to the performers, recordists and contributors.

[parts.json](parts.json) lists the exact revision of each collection, the original path of every recording, and its place in the bank. The extracts are trimmed, high-pass filtered, normalized and sequenced in a stereo 48 kHz file with 50 ms between takes. Each entry gives the start and length in sample frames, the MIDI note at concert pitch, the tuning offset in cents and the attack lead in milliseconds. Unpitched percussion has a note value of zero.

The [Contacts bank](Contacts.m4a) supplies 38 additional extracts from the same two collections. Short, close recordings of anvils, brake drums, ratchets, cabasas, sleigh bells, slapsticks, woodblocks, claves, maracas and suspended cymbals are layered into the sound of boots, armour, tools and weapons. The [index](contacts.json) includes the source paths and sample offsets in this mono 48 kHz Apple Lossless file.
