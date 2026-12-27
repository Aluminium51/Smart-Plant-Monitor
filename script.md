<!-- Initialize PlatformIO -->
$env:Path += ";$env:USERPROFILE\.platformio\penv\Scripts"  

<!-- Upload and monitor the ESP32 -->
pio run -t upload
pio device monitor -b 115200