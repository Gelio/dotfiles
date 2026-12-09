// Tells glazewm-helper whether the displays are asleep, so it can bring
// Zebar's bar back after a display-only sleep. sleepwatcher's display events
// never fire on some Macs (macOS 27 on Apple Silicon, for one), and Zebar
// closes its bar when the display sleeps. install.sh compiles this to
// ~/.local/bin/glazewm-display-check.
//
// Usage: glazewm-display-check
// Exit status:
//   0  at least one display is awake
//   1  every display is asleep (or none is connected)
//   3  CGGetOnlineDisplayList failed
import CoreGraphics
import Foundation

var count: UInt32 = 0
guard CGGetOnlineDisplayList(0, nil, &count) == .success else { exit(3) }
var displays = [CGDirectDisplayID](repeating: 0, count: Int(count))
guard CGGetOnlineDisplayList(count, &displays, &count) == .success else { exit(3) }

// Online displays include sleeping ones, unlike active displays.
let awake = displays.prefix(Int(count)).filter { CGDisplayIsAsleep($0) == 0 }
print("\(awake.count) of \(count) displays awake")
exit(awake.isEmpty ? 1 : 0)
