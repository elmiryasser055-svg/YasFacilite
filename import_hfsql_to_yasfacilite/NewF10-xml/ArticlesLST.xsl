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
<td bgcolor="A0A0A0"><font face="Tahoma"><b>IDArticles</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>CodeSociete</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Libelle</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>PrixUnit</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>ValideX</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>QI</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Val_I</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>QE</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Val_E</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>QS</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Val_S</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>QR</b></font></td>
<td bgcolor="A0A0A0"><font face="Tahoma"><b>Val_R</b></font></td>
</tr>
<xsl:for-each select="WINDEV_TABLE/Table_Contenu">
  <tr>
<td bgcolor="C9E3ED"><font face="Tahoma" size="-1"><xsl:value-of select="N__Enr." /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="IDArticles" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="CodeSociete" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Libelle" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="PrixUnit" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="ValideX" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="QI" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Val_I" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="QE" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Val_E" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="QS" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Val_S" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="QR" /></font></td>
<td bgcolor="EFEFEF"><font face="Tahoma" size="-1"><xsl:value-of select="Val_R" /></font></td>
  </tr>
</xsl:for-each>
</table>
</center>
</body>
</html>
