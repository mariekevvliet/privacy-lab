@echo off
rem pfilter vanaf de commandoregel (Windows). Zie: pfilter --help
"%~dp0node_modules\.bin\tsx.cmd" "%~dp0packages\privacyfilter\cli\src\index.ts" %*
