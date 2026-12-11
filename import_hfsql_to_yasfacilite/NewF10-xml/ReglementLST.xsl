<?xml version="1.0" encoding="UTF-8" ?> 
<html xsl:version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
<body bgcolor="FFFFD9">
<table border="0" bgcolor="0066CC" width="100%">
<tr>
<td><font face="Tahoma" color="FFFFD9" size="+2">Table_Contenu</font></td>
</tr>
</table>
<p/>
<center>
<table border="1" bordercolor="FFFFD9" cellpadding="3">
<tr>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>N__Enr.</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDClients</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDAchats</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDReglement</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDTextLST</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDTextLIG</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeSociete</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>OrdreX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDRegOrdre</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DossierAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>MoisX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DateReg</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeReg</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Montant</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>FichierTXT</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>EtatX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Remarque</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NomCliFR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>PrenCliFR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPClient</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPCle</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>ValideX</b></font></td>
</tr>
<xsl:for-each select="WINDEV_TABLE/Table_Contenu">
  <tr>
<td bgcolor="C9E3ED"><font face="Tahoma" size="-1"><xsl:value-of select="N__Enr." /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDClients" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDAchats" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDReglement" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDTextLST" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDTextLIG" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeSociete" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="OrdreX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDRegOrdre" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DossierAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="MoisX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DateReg" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeReg" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Montant" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="FichierTXT" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="EtatX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Remarque" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NomCliFR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="PrenCliFR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPClient" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPCle" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="ValideX" /></font></td>
  </tr>
</xsl:for-each>
</table>
</center>
</body>
</html>
