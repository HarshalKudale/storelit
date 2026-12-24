/** Measures of the devices in packages/render/models, in millimetres. Written by scripts/models/draw.py. */
export interface DeviceShape {
  /** Width, height and depth of the front's body, without buttons, cameras and stand. */
  size: readonly [number, number, number]
  /** Beside, above and below the screen. */
  edge: readonly [number, number, number]
  /** Radius of the body's corners, of phones and tablets. */
  corner?: number
  /** Radius of the screen's corners, above and below, where they do not follow the body's. */
  round?: readonly [number, number]
  /** Where our glass starts, from the side. */
  rim?: number
  bend?: readonly (readonly [number, number])[]
  gap?: readonly [number, number]
  sunk?: number
  /** What sits over the screen: its width, its height, and its middle below the screen's upper edge. */
  cut?: readonly [number, number, number]
}
export const SHAPES = {"iphone-pro": {"size": [78.0, 163.4, 8.75], "edge": [2.56, 2.52, 2.52], "corner": 12.8, "rim": 1.2, "cut": [15.9, 6.1, 5.3]}, "macbook-pro": {"size": [355.6, 243.0, 3.4], "edge": [4.2, 4.2, 12.2], "round": [5.2, 2.6], "cut": [12.4, 5.6, 4.7]}, "android-round": {"size": [71.2, 151.7, 7.97], "edge": [3.01, 2.9, 3.94], "corner": 8.58, "rim": 2.1}, "android-square": {"size": [75.9, 163.9, 11.0], "edge": [1.59, 2.59, 3.76], "corner": 5.18, "bend": [[0.4, -1.67], [0.5, -1.51], [0.6, -1.35], [0.7, -1.19], [0.9, -0.99], [1.1, -0.79], [1.3, -0.63], [1.5, -0.51], [1.7, -0.38], [2.0, -0.25], [2.4, -0.11], [3.0, -0.02]], "rim": 0.35}, "imac": {"size": [547, 376.82, 8.39], "edge": [14.31, 16.23, 69.01], "gap": [0.71, 0.0]}, "ipad": {"size": [214.9, 280.6, 5.9], "edge": [9.09, 9.09, 9.09], "corner": 10.34, "rim": 1.3}, "iphone-notch": {"size": [71.5, 146.7, 7.4], "edge": [3.45, 3.45, 3.45], "corner": 11.58, "rim": 1.0}, "iphone": {"size": [71.6, 147.6, 7.8], "edge": [3.26, 3.26, 3.26], "corner": 10.7, "rim": 1.0}, "laptop-dark": {"size": [322.8, 221.87, 3.46], "edge": [5.19, 17.42, 28.71], "gap": [0.0, 3.18], "sunk": 2.02}, "laptop": {"size": [312, 223, 10.31], "edge": [5.14, 15.23, 19.2], "gap": [0.01, 0.0]}, "macbook-air": {"size": [304.1, 212.4, 9.63], "edge": [8.55, 14.6, 18.43], "gap": [0.0, 0.31]}, "monitor": {"size": [614, 366, 26], "edge": [9.14, 15.45, 15.45], "gap": [0.0, 4.97], "sunk": 2.41}, "phone": {"size": [75.6, 165.1, 9.24], "edge": [2.3, 3.66, 3.66], "corner": 7.54, "bend": [[0.8, -0.55], [1.0, -0.37], [1.2, -0.18], [1.6, -0.03], [1.7, -0.0]], "rim": 0.75}} as const satisfies Record<string, DeviceShape>
