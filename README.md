# Hand Control System

Hand tracking interactive target game and system volume controller built with MediaPipe and OpenCV, including both a **playable browser edition** for GitHub Pages and the **Python 3.13 desktop notebooks**.

## Playable Browser Version (GitHub Pages)

Open `index.html` via any local static server (or visit the deployed GitHub Pages URL) to play directly in your browser:

- **Webcam Hand Tracking**: Uses `@mediapipe/tasks-vision` (`HandLandmarker`) in WebAssembly with local browser camera frames to track 21 hand landmarks and detect collisions between your index fingertip (landmark `8`) and the green target ring.
- **Practice Mode (No Camera Required)**: Play using keyboard arrow keys (`Shift` + arrows for faster movement), mouse, or touch screen.
- **Round Formats & Controls**: Choose free play or a 60-second timed round, adjust target ring radius (`18 px`, `25 px`, `35 px`), pause/resume (`P`), reset score (`R`), and switch between light and dark themes.

### Run Locally in Browser

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Python Desktop Notebooks

- `Game Hand Tracking.ipynb`: Webcam target game built with `opencv-python` (`cv2`) and the MediaPipe Tasks Python `HandLandmarker` API (`hand_landmarker.task`). Press `q` or `Esc` to close the OpenCV window.
- `Hand Volume Monitor.ipynb`: Windows audio volume control driven by thumb-to-index-finger distance using MediaPipe and `pycaw`.
