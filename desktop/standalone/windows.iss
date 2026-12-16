#define AppName "WellassaRobotic IDE"
[Setup]
AppId=lk.wellassarobotic.ide.windows.standalone
AppName={#AppName}
AppVersion=0.1.0
DefaultDirName={localappdata}\Programs\WellassaRobotic IDE
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
MinVersion=10.0
OutputDir=..\windows-delivery
OutputBaseFilename=WellassaRobotic-IDE-Windows-x64-Setup
DiskSpanning=yes
DiskSliceSize=1800000000
SlicesPerDisk=1
Compression=lzma2/fast
SolidCompression=no
UninstallDisplayIcon={app}\WellassaRobotic IDE.exe
WizardStyle=modern
[Files]
Source: "..\dist-windows-standalone\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\WellassaRobotic IDE.exe"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\WellassaRobotic IDE.exe"; Tasks: desktopicon
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
[Run]
Filename: "{app}\WellassaRobotic IDE.exe"; Description: "Launch WellassaRobotic IDE"; Flags: nowait postinstall skipifsilent
