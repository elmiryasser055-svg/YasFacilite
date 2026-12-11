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
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDTextLST</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>FichierLibelle</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeSociete</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>FichierContenu</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Remarque</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Transf</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>AnneeX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>MoisX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>DateX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CheminX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Montant0</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Montant1</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Montant2</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>MontantGen</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>ValideX</b></font></td>
</tr>
<xsl:for-each select="WINDEV_TABLE/Table_Contenu">
  <tr>
<td bgcolor="C9E3ED"><font face="Tahoma" size="-1"><xsl:value-of select="N__Enr." /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDTextLST" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="FichierLibelle" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeSociete" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="FichierContenu" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Remarque" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Transf" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="AnneeX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="MoisX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="DateX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CheminX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Montant0" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Montant1" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Montant2" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="MontantGen" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="ValideX" /></font></td>
  </tr>
</xsl:for-each>
</table>
</center>
</body>
</html>
