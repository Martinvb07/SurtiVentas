; Personalización del asistente de instalación de SurtiVentas (NSIS / electron-builder).

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bienvenido a la instalación de SurtiVentas"
  !define MUI_WELCOMEPAGE_TEXT "Este asistente instalará SurtiVentas ${VERSION} en su equipo.$\r$\n$\r$\nSurtiVentas es el ERP de distribución mayorista: compras, inventario, pedidos, alistamiento, rutas, entregas, facturación y cartera en un solo lugar.$\r$\n$\r$\nAntes de continuar:$\r$\n  • Cierre SurtiVentas si está abierto.$\r$\n  • Tenga a mano el usuario y la contraseña que le entregó el administrador de su empresa.$\r$\n$\r$\nHaga clic en Siguiente para continuar."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function OpenGuide
    ExecShell "open" "$INSTDIR\resources\docs\guia.html"
  FunctionEnd

  !define MUI_FINISHPAGE_TITLE "SurtiVentas quedó instalado"
  !define MUI_FINISHPAGE_TEXT "La instalación terminó correctamente.$\r$\n$\r$\nEncontrará SurtiVentas en el Escritorio y en el menú Inicio. Ingrese con el usuario y la contraseña de su empresa.$\r$\n$\r$\nSi se cae el internet puede seguir tomando pedidos: se envían solos cuando vuelve la conexión."
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Abrir SurtiVentas ahora"
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Ver la guía de uso"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "OpenGuide"
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !insertmacro MUI_PAGE_FINISH
!macroend
