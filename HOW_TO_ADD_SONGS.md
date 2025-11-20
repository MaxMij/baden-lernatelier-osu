# How to Add Songs to Your Osu! Game

## Step 1: Get Your Audio File
- Supported formats: MP3, WAV, OGG
- Place the audio file in the same folder as your game files
- Example: `song.mp3`, `my-music.wav`

## Step 2: Load the Song in JavaScript
Open `script.js` and find this line at the bottom:
```javascript
// loadSong('your-song-file.mp3', 120, 0);
```

Uncomment and modify it like this:
```javascript
loadSong('your-song-file.mp3', BPM, OFFSET);
```

### Parameters:
- **'your-song-file.mp3'**: Replace with your actual filename
- **BPM**: The beats per minute of your song (use a BPM detector online)
- **OFFSET**: Milliseconds to delay audio start (for sync adjustment)

## Step 3: Examples

```javascript
// For a 128 BPM song with no offset
loadSong('dance-song.mp3', 128, 0);

// For a 140 BPM song with 500ms delay
loadSong('electronic-track.wav', 140, 500);

// For a slower 90 BPM song
loadSong('chill-music.mp3', 90, 0);
```

## Step 4: Find BPM of Your Song
1. Use online BPM detectors like:
   - https://songbpm.com/
   - https://www.beatsperminuteonline.com/
2. Or count manually: Play the song and tap along for 15 seconds, multiply by 4

## Step 5: Adjust Timing (Optional)
- If circles appear too early: increase the OFFSET (e.g., 200, 500)
- If circles appear too late: decrease the OFFSET (e.g., -200, -500)
- Test and adjust until circles sync with the beat

## Step 6: Custom Beat Maps (Advanced)
You can create custom beat patterns by modifying the `beatMap` arrays in the `changeSongPattern()` function:

```javascript
// Custom pattern example
beatMap = [
    [1, 0, 1, 0],      // Beats 1 and 3
    [1, 0.5, 0, 1],    // Beat 1, half-beat 2.5, beat 4
    [1, 1, 1, 0],      // Beats 1, 2, and 3
    [1, 0, 0.5, 0.5],  // Beat 1 and two half-beats
];
```

## Notes:
- Browser security may require user interaction before playing audio
- The game will automatically adjust difficulty over time
- Volume can be controlled with `setAudioVolume(0.5)` (0.0 to 1.0)
