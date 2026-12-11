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
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeSociete</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeClients</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeClients</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeOrganisme</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeCode</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeFamEtatCli</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DossierClient</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPClient</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CCPCle</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NomCliFR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>PrenCliFR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NomPrenomFR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>NomCliAR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>PrenCliAR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Adresse</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Tel</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Mail</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>LibOrganisme</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CNINum</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CNIDate</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CNILieu</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TypeReglement</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>JrePrelev</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalMnt</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalRemise</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalAchat</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalAvance</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalReg</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalReste</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalRegul</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>TotalSolde</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CreerLe</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CreerPar</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>ValideX</b></font></td>
</tr>
<xsl:for-each select="WINDEV_TABLE/Table_Contenu">
  <tr>
<td bgcolor="C9E3ED"><font face="Tahoma" size="-1"><xsl:value-of select="N__Enr." /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDClients" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeSociete" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeClients" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeClients" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeOrganisme" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeCode" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeFamEtatCli" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DossierClient" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPClient" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CCPCle" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NomCliFR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="PrenCliFR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NomPrenomFR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="NomCliAR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="PrenCliAR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Adresse" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Tel" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Mail" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="LibOrganisme" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CNINum" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CNIDate" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CNILieu" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TypeReglement" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="JrePrelev" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalMnt" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalRemise" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalAchat" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalAvance" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalReg" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalReste" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalRegul" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="TotalSolde" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CreerLe" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CreerPar" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="ValideX" /></font></td>
  </tr>
</xsl:for-each>
</table>
</center>
</body>
</html>
