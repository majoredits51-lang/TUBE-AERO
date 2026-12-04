; Inno Setup script for Tube (Inno Setup 6.3+).  https://jrsoftware.org/isinfo.php
; Build the app first (build.bat does both steps), then:   iscc packaging\tube.iss
; Output: dist\installer\Tube-Setup-<version>.exe

#define MyAppName      "Tube"
#define MyAppVersion   "1.0.0"
#define MyAppPublisher "Tube"
#define MyAppExeName   "Tube.exe"
; MyAppMutex must match MUTEX_NAME in desktop.py
#define MyAppMutex     "TubeDesktopClientMutex"
#define WebView2Setup  "MicrosoftEdgeWebview2Setup.exe"

[Setup]
; Keep this AppId forever: it is how upgrades and the uninstaller recognise the app.
AppId={{9A4E2C71-3B5D-4F86-A1C9-7D2E8B0F6A53}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
VersionInfoVersion={#MyAppVersion}
VersionInfoProductName={#MyAppName}
VersionInfoDescription={#MyAppName} Setup

; Per-user install by default (no admin prompt, goes to %LOCALAPPDATA%\Programs\Tube).
; The first page lets the user switch to "install for all users" if they want.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
UsePreviousAppDir=yes

ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

AppMutex={#MyAppMutex}
CloseApplications=yes
RestartApplications=no

OutputDir=..\dist\installer
OutputBaseFilename={#MyAppName}-Setup-{#MyAppVersion}
SetupIconFile=tube.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}
WizardStyle=modern
WizardImageFile=wizard-large.bmp
WizardSmallImageFile=wizard-small.bmp
Compression=lzma2/ultra64
SolidCompression=yes
LZMAUseSeparateProcess=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
; The whole PyInstaller output folder (Python + pywebview + yt-dlp + QuickJS + the app). Nothing else needs to be installed.
Source: "..\dist\{#MyAppName}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; Microsoft's tiny WebView2 bootstrapper, only unpacked and run if the runtime is missing (rare on Windows 10/11).
Source: "{#WebView2Setup}"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: NeedsWebView2

[InstallDelete]
; Remove files from an older version so stale modules can't linger after an upgrade.
Type: filesandordirs; Name: "{app}\_internal"

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{tmp}\{#WebView2Setup}"; Parameters: "/silent /install"; StatusMsg: "Installing Microsoft Edge WebView2 Runtime..."; Check: NeedsWebView2; Flags: waituntilterminated
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
const
  WV2_CLIENT = '\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function WebView2Version(Root: Integer; Key: String): String;
begin
  if not RegQueryStringValue(Root, Key, 'pv', Result) then
    Result := '';
end;

{ WebView2 Runtime is installed if any of Microsoft's documented registry locations has a real version. }
function NeedsWebView2(): Boolean;
var
  V: String;
begin
  V := WebView2Version(HKLM, 'SOFTWARE\WOW6432Node' + WV2_CLIENT);
  if (V = '') or (V = '0.0.0.0') then
    V := WebView2Version(HKLM, 'SOFTWARE' + WV2_CLIENT);
  if (V = '') or (V = '0.0.0.0') then
    V := WebView2Version(HKCU, 'Software' + WV2_CLIENT);
  Result := (V = '') or (V = '0.0.0.0');
end;

{ On uninstall, offer to remove the library, settings and downloaded tools (kept by default). Downloaded videos are never touched. }
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DataDir := ExpandConstant('{localappdata}\{#MyAppName}');
    if DirExists(DataDir) and not UninstallSilent() then
      if MsgBox('Also delete your subscriptions, saved videos, history, settings and the ffmpeg/yt-dlp updates?' + #13#10 + '(Your downloaded videos are not affected.)' + #13#10#13#10 + DataDir,
                mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(DataDir, True, True, True);
  end;
end;
