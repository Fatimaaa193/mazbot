import ctypes
import glob
import os
import shutil
import sys
import time

IS_WINDOWS = sys.platform == "win32"


if IS_WINDOWS:
    class _FILETIME(ctypes.Structure):
        _fields_ = [
            ("dwLowDateTime", ctypes.c_uint32),
            ("dwHighDateTime", ctypes.c_uint32),
        ]

    class _MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_uint32),
            ("dwMemoryLoad", ctypes.c_uint32),
            ("ullTotalPhys", ctypes.c_uint64),
            ("ullAvailPhys", ctypes.c_uint64),
            ("ullTotalPageFile", ctypes.c_uint64),
            ("ullAvailPageFile", ctypes.c_uint64),
            ("ullTotalVirtual", ctypes.c_uint64),
            ("ullAvailVirtual", ctypes.c_uint64),
            ("ullAvailExtendedVirtual", ctypes.c_uint64),
        ]

    def _filetime_to_int(ft):
        return (ft.dwHighDateTime << 32) | ft.dwLowDateTime


def get_source_label():
    return "windows-host" if IS_WINDOWS else "linux-host"


def get_cpu_info():
    if IS_WINDOWS:
        # Windows does not expose POSIX 1/5/15m load averages directly
        return None
    try:
        with open("/proc/loadavg", "r") as file:
            load = file.read().split()

        return {
            "load_1min": float(load[0]),
            "load_5min": float(load[1]),
            "load_15min": float(load[2]),
        }

    except (OSError, ValueError, IndexError):
        print("Warning: Could not read CPU load information.")
        return None


def get_memory_info():
    if IS_WINDOWS:
        try:
            mem = _MEMORYSTATUSEX()
            mem.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
            if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(mem)):
                raise OSError("GlobalMemoryStatusEx failed")

            total = mem.ullTotalPhys
            available = mem.ullAvailPhys
            used = total - available
            percentage = (used / total) * 100.0 if total > 0 else 0.0

            return {
                "total_mb": round(total / (1024 ** 2), 2),
                "used_mb": round(used / (1024 ** 2), 2),
                "usage_percent": round(percentage, 2),
            }
        except (OSError, AttributeError, ZeroDivisionError):
            print("Warning: Could not read Windows memory information.")
            return None

    try:
        memory = {}

        with open("/proc/meminfo", "r") as file:
            for line in file:
                parts = line.split()

                if parts[0] in ["MemTotal:", "MemAvailable:"]:
                    memory[parts[0].replace(":", "")] = int(parts[1])

        total = memory["MemTotal"]
        available = memory["MemAvailable"]

        used = total - available
        percentage = (used / total) * 100

        return {
            "total_mb": round(total / 1024, 2),
            "used_mb": round(used / 1024, 2),
            "usage_percent": round(percentage, 2),
        }

    except (OSError, ValueError, KeyError, ZeroDivisionError):
        print("Warning: Could not read memory information.")
        return None


def get_cpu_usage():
    if IS_WINDOWS:
        def read_win_times():
            idle = _FILETIME()
            kernel = _FILETIME()
            user = _FILETIME()
            if not ctypes.windll.kernel32.GetSystemTimes(
                ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user)
            ):
                raise OSError("GetSystemTimes failed")
            return _filetime_to_int(idle), _filetime_to_int(kernel), _filetime_to_int(user)

        try:
            idle1, kernel1, user1 = read_win_times()
            time.sleep(1)
            idle2, kernel2, user2 = read_win_times()

            idle_delta = idle2 - idle1
            kernel_delta = kernel2 - kernel1
            user_delta = user2 - user1

            # Note: On Windows, kernel time includes idle time.
            total_delta = kernel_delta + user_delta
            busy_delta = (kernel_delta - idle_delta) + user_delta

            if total_delta <= 0:
                return 0.0

            usage = (busy_delta / total_delta) * 100.0
            return round(max(0.0, min(100.0, usage)), 2)
        except (OSError, AttributeError):
            print("Warning: Could not read Windows CPU usage.")
            return None

    def read_cpu_times():
        with open("/proc/stat", "r") as file:
            values = file.readline().split()[1:]

        if len(values) < 5:
            raise ValueError("Incomplete CPU data")

        values = [int(value) for value in values]

        idle = values[3] + values[4]
        total = sum(values)

        return total, idle

    try:
        total1, idle1 = read_cpu_times()
        time.sleep(1)
        total2, idle2 = read_cpu_times()

        total_difference = total2 - total1
        idle_difference = idle2 - idle1

        if total_difference <= 0:
            return 0.0

        usage = (1 - idle_difference / total_difference) * 100

        return round(max(0.0, min(100.0, usage)), 2)

    except (OSError, ValueError, IndexError):
        print("Warning: Could not read CPU usage.")
        return None


def get_disk_info():
    """Return disk space usage (separate from disk I/O activity)."""
    try:
        target = (os.environ.get("SystemDrive", "C:") + "\\") if IS_WINDOWS else "/"
        total, used, free = shutil.disk_usage(target)

        if total == 0:
            raise ZeroDivisionError

        return {
            "total_gb": round(total / (1024 ** 3), 2),
            "used_gb": round(used / (1024 ** 3), 2),
            "free_gb": round(free / (1024 ** 3), 2),
            "usage_percent": round((used / total) * 100, 2),
        }

    except OSError:
        print("Warning: Could not read disk information.")
        return None

    except ZeroDivisionError:
        print("Warning: Disk size is zero.")
        return None


def get_network_info():
    if IS_WINDOWS:
        return None
    try:
        interfaces = {}

        with open("/proc/net/dev", "r") as file:
            lines = file.readlines()[2:]

        for line in lines:
            interface_data = line.split()

            if len(interface_data) < 10:
                continue

            interface_name = interface_data[0].replace(":", "")

            received_bytes = int(interface_data[1])
            transmitted_bytes = int(interface_data[9])

            interfaces[interface_name] = {
                "received_bytes": received_bytes,
                "transmitted_bytes": transmitted_bytes,
            }

        return interfaces

    except (OSError, ValueError, IndexError):
        print("Warning: Could not read network information.")
        return None


def get_cpu_count():
    return os.cpu_count() or 1


def get_temperature():
    """Read CPU/thermal zone temperature in Celsius (Linux /sys/class/thermal)."""
    if IS_WINDOWS:
        # Standard Windows user-mode APIs do not reliably expose CPU package temp.
        return None
    try:
        temps = []
        for path in glob.glob("/sys/class/thermal/thermal_zone*/temp"):
            try:
                with open(path, "r") as file:
                    raw = int(file.read().strip())
                celsius = raw / 1000.0 if raw > 200 else float(raw)
                if 0.0 < celsius < 150.0:
                    temps.append(round(celsius, 1))
            except (OSError, ValueError):
                continue

        if temps:
            return max(temps)
        return None
    except OSError:
        return None


def get_zombie_count():
    """Count zombie processes ('Z' state) from /proc/[pid]/stat as an extra metric."""
    if IS_WINDOWS:
        return 0
    zombies = 0
    try:
        for entry in os.listdir("/proc"):
            if not entry.isdigit():
                continue
            stat_path = os.path.join("/proc", entry, "stat")
            try:
                with open(stat_path, "r") as file:
                    content = file.read()
                rparen = content.rfind(")")
                if rparen != -1:
                    state = content[rparen + 2 : rparen + 3]
                    if state == "Z":
                        zombies += 1
            except OSError:
                continue
    except OSError:
        return 0
    return zombies


def get_uptime_seconds():
    """Read host uptime in seconds."""
    if IS_WINDOWS:
        try:
            return int(ctypes.windll.kernel32.GetTickCount64() // 1000)
        except (OSError, AttributeError):
            return 0
    try:
        with open("/proc/uptime", "r") as file:
            return int(float(file.read().split()[0]))
    except (OSError, ValueError, IndexError):
        return 0


if __name__ == "__main__":
    print("Source:", get_source_label())
    print("CPU Information:", get_cpu_info())
    print("Actual CPU Usage:", get_cpu_usage(), "%")
    print("Memory Information:", get_memory_info())
    print("Disk Space Information:", get_disk_info())
    print("Network Information:", get_network_info())
    print("Temperature (C):", get_temperature())
    print("Zombie Processes:", get_zombie_count())
    print("Uptime (s):", get_uptime_seconds())
