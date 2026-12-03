// Tells glazewm-helper whether macOS has disabled GlazeWM's keyboard event
// tap. macOS disables a tap whose callback takes too long, and GlazeWM 3.10.1
// never turns it back on (glzr-io/glazewm#1479), so its keybindings stay dead.
// No other process can re-enable the tap. install.sh compiles this to
// ~/.local/bin/glazewm-tap-check.
//
// Usage: glazewm-tap-check <pid>...
// Exit status:
//   0  every keyboard tap of those processes is enabled
//   1  one is disabled (details on stdout)
//   2  usage error
//   3  CGGetEventTapList failed
//   4  those processes have no keyboard tap (yet)
import CoreGraphics
import Foundation

let pids = CommandLine.arguments.dropFirst().map { pid_t($0) }
guard !pids.isEmpty, !pids.contains(nil) else {
  FileHandle.standardError.write("usage: glazewm-tap-check <pid>...\n".data(using: .utf8)!)
  exit(2)
}

var count: UInt32 = 0
guard CGGetEventTapList(0, nil, &count) == .success else { exit(3) }
var taps = [CGEventTapInformation](repeating: CGEventTapInformation(), count: Int(count))
guard CGGetEventTapList(count, &taps, &count) == .success else { exit(3) }

let keyDown = CGEventMask(1) << CGEventType.keyDown.rawValue
var found = false
for tap in taps.prefix(Int(count))
where pids.contains(tap.tappingProcess) && tap.eventsOfInterest & keyDown != 0 {
  found = true
  if !tap.enabled {
    print(
      "tap \(tap.eventTapID) of pid \(tap.tappingProcess) is disabled, "
        + "average latency \(Int(tap.avgUsecLatency / 1000)) ms")
    exit(1)
  }
}
exit(found ? 0 : 4)
