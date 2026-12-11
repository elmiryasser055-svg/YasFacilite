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
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDAchatsLST</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeSociete</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeCode</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>MoisX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DateAchats</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DossierAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DossierCCP</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NbEchINI</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NBEchAVN</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NBEchREG</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NbEchRST</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DateDebut</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DateFin</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TypeReglement</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>JrePrelev</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>MntPrelev</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeFEtatAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPClient</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPCle</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalMnt</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalRemise</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalAvance</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalReg</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalReste</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalRegul</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalSolde</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Remarque</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CreerLe</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CreerPar</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>ValideX</b></font></td>
</tr>
<xsl:for-each select="WINDEV_TABLE/Table_Contenu">
  <tr>
<td bgcolor="C9E3ED"><font face="Tahoma" size="-1"><xsl:value-of select="N__Enr." /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDClients" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDAchatsLST" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeSociete" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeCode" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="MoisX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DateAchats" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DossierAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DossierCCP" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NbEchINI" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NBEchAVN" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NBEchREG" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NbEchRST" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DateDebut" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DateFin" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TypeReglement" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="JrePrelev" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="MntPrelev" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeFEtatAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPClient" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPCle" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalMnt" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalRemise" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalAvance" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalReg" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalReste" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalRegul" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalSolde" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Remarque" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CreerLe" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CreerPar" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="ValideX" /></font></td>
  </tr>
</xsl:for-each>
</table>
</center>
</body>
</html>
