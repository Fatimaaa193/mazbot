
# SysPet - Bug Stories

## Bug 1: NameError in CPU Usage Function

### Problem
The program raised a NameError because `get_cpu_usage()` was defined below the main execution block.

### Cause
Python executed the main block before reaching the function definition.

### Fix
Moved the function definition above the main execution block.

### Lesson
Functions must be defined before code tries to call them during execution.

## Bug 2: SyntaxError in Disk Information Function

### Problem
The program reported a syntax error while defining the disk information dictionary.

### Cause
A closing curly brace was missing.

### Fix
Added the missing closing brace.

### Lesson
Dictionary brackets and braces must be correctly opened and closed.

## Bug 3: NameError in Disk Information Function

### Problem
The program raised a NameError when trying to call `get_disk_info()`.

### Cause
The function was defined below the main execution block.

### Fix
Moved the function definition above the main execution block.

### Lesson
Organizing functions before the main execution block prevents this type of error.
