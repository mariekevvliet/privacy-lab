@echo off
rem dummydatamaker vanaf de commandoregel (Windows). Zie: dummy --help
"%~dp0node_modules\.bin\tsx.cmd" "%~dp0packages\dummydata\cli\src\index.ts" %*
