"use client"

import { useState } from "react"
import { Copy, RotateCcw, Download, Key, Shield, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getTextareaClasses } from "@/lib/utils"
import { useTranslations } from '@/i18n/compat';
import { ToolSEOSection } from "@/components/seo/tool-seo-section"
import CryptoJS from 'crypto-js'

const IV_BYTES = 16
const IV_BASE64_LENGTH = 24
const byteFormats = ["text", "base64", "hex"] as const
type ByteFormat = typeof byteFormats[number]
type IvSource = "manual" | "key" | "ciphertext"

function decodeBytes(value: string, format: ByteFormat) {
  if (format === "base64") return CryptoJS.enc.Latin1.parse(atob(value))
  if (format === "hex") {
    const hex = value.trim()
    if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) throw new Error("Invalid hex")
    return CryptoJS.enc.Hex.parse(hex)
  }
  return CryptoJS.enc.Utf8.parse(value)
}

function generateValue(size: number, format: ByteFormat) {
  if (format === "hex") return CryptoJS.lib.WordArray.random(size).toString(CryptoJS.enc.Hex)
  if (format === "base64") return CryptoJS.lib.WordArray.random(size).toString(CryptoJS.enc.Base64)

  let text = ""
  while (text.length < size) {
    const base64 = CryptoJS.lib.WordArray.random(size).toString(CryptoJS.enc.Base64)
    text += base64.replace(/[^A-Za-z0-9]/g, "")
  }
  return text.slice(0, size)
}

const strictPkcs7: typeof CryptoJS.pad.Pkcs7 = {
  pad: CryptoJS.pad.Pkcs7.pad,
  unpad(data) {
    const byteAt = (index: number) => (data.words[index >>> 2] >>> (24 - (index % 4) * 8)) & 0xff
    const length = byteAt(data.sigBytes - 1)
    if (length < 1 || length > IV_BYTES || length > data.sigBytes) throw new Error("Invalid PKCS#7 padding")
    for (let index = data.sigBytes - length; index < data.sigBytes; index++) {
      if (byteAt(index) !== length) throw new Error("Invalid PKCS#7 padding")
    }
    data.sigBytes -= length
  },
}

function ByteFormatSelect({ field, value, onChange, disabled }: {
  field: "key" | "iv"
  value: ByteFormat
  onChange: (value: ByteFormat) => void
  disabled?: boolean
}) {
  const t = useTranslations("tools.aes-encrypt-decrypt")
  const id = `aes-${field}-format`

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Label id={`${id}-label`} htmlFor={id}>{t("format_label")}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} aria-labelledby={`aes-${field}-label ${id}-label`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {byteFormats.map((format) => <SelectItem key={format} value={format}>{t(`format_${format}`)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

export default function AesEncryptDecryptPage() {
  const t = useTranslations("tools.aes-encrypt-decrypt")
  const common = useTranslations("common")

  const [input, setInput] = useState("Secret message to encrypt")
  const [key, setKey] = useState("")
  const [keyFormat, setKeyFormat] = useState<ByteFormat>("text")
  const [iv, setIv] = useState("")
  const [ivFormat, setIvFormat] = useState<ByteFormat>("text")
  const [ivSource, setIvSource] = useState<IvSource>("manual")
  const [prependIv, setPrependIv] = useState(false)
  const [mode, setMode] = useState("CBC")
  const [padding, setPadding] = useState("PKCS7")
  const [output, setOutput] = useState("")
  const [generatedIv, setGeneratedIv] = useState("")
  const [error, setError] = useState("")

  const getPaddingMode = () => {
    switch (padding) {
      case "ISO10126":
        return CryptoJS.pad.Iso10126
      case "ISO97971":
        return CryptoJS.pad.Iso97971
      case "ZeroPadding":
        return CryptoJS.pad.ZeroPadding
      case "NoPadding":
        return CryptoJS.pad.NoPadding
      case "AnsiX923":
        return CryptoJS.pad.AnsiX923
      default:
        return strictPkcs7
    }
  }

  const readKey = () => {
    const bytes = decodeBytes(key, keyFormat)
    if (![16, 24, 32].includes(bytes.sigBytes)) throw new Error("Invalid AES key length")
    return bytes
  }

  const readIv = (keyBytes: CryptoJS.lib.WordArray, value: string) => {
    if (ivSource === "key") return CryptoJS.lib.WordArray.create(keyBytes.words.slice(0, IV_BYTES / 4), IV_BYTES)
    const bytes = decodeBytes(value, ivSource === "ciphertext" ? "base64" : ivFormat)
    if (bytes.sigBytes !== IV_BYTES) throw new Error("Invalid IV length")
    return bytes
  }

  const showResult = (value: string, randomIv = "") => {
    setOutput(value)
    setGeneratedIv(randomIv)
    setError("")
  }

  const showError = (message: string) => {
    showResult("")
    setError(message)
  }

  const encryptText = () => {
    if (!input.trim() || !key) return showError(t("missing_input_key"))

    let keyBytes
    try {
      keyBytes = readKey()
    } catch {
      return showError(t("invalid_key"))
    }

    let ivValue = iv
    let ivBytes
    try {
      if (ivSource === "manual" && !ivValue) ivValue = generateValue(IV_BYTES, ivFormat)
      ivBytes = ivSource === "ciphertext" ? CryptoJS.lib.WordArray.random(IV_BYTES) : readIv(keyBytes, ivValue)
    } catch {
      return showError(t("invalid_iv"))
    }

    try {
      const encrypted = CryptoJS.AES.encrypt(input, keyBytes, {
        iv: ivBytes,
        mode: CryptoJS.mode.CBC,
        padding: getPaddingMode()
      })
      const ciphertext = encrypted.ciphertext.toString(CryptoJS.enc.Base64)
      const base64Iv = ivBytes.toString(CryptoJS.enc.Base64)
      if (ivSource === "manual" && !iv) setIv(ivValue)
      showResult(prependIv ? base64Iv + ciphertext : ciphertext, ivSource === "ciphertext" && !prependIv ? base64Iv : "")
    } catch {
      showError(common("error"))
    }
  }

  const decryptText = () => {
    try {
      const keyBytes = readKey()
      const encoded = input.trim()
      const prefixLength = ivSource === "ciphertext" ? IV_BASE64_LENGTH : 0
      const ivBytes = readIv(keyBytes, prefixLength ? encoded.slice(0, prefixLength) : iv)
      const ciphertext = decodeBytes(encoded.slice(prefixLength), "base64")
      if (ciphertext.sigBytes === 0 || ciphertext.sigBytes % IV_BYTES !== 0) {
        throw new Error("Invalid ciphertext length")
      }

      const decrypted = CryptoJS.AES.decrypt(CryptoJS.lib.CipherParams.create({ ciphertext }), keyBytes, {
        iv: ivBytes,
        mode: CryptoJS.mode.CBC,
        padding: getPaddingMode()
      })

      const decryptedText = decrypted.toString(CryptoJS.enc.Utf8)
      if (!decryptedText) throw new Error("Empty plaintext")
      showResult(decryptedText)
    } catch {
      showError(t("decrypt_failed"))
    }
  }

  const copyToClipboard = async () => {
    if (output) {
      try {
        await navigator.clipboard.writeText(output)
      } catch {
        console.error("Failed to copy")
      }
    }
  }

  const clearAll = () => {
    setInput("")
    setKey("")
    setIv("")
    showResult("")
  }

  const downloadText = () => {
    if (output) {
      const blob = new Blob([output], { type: "text/plain" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "aes-result.txt"
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("name")}</h1>
        <p className="text-muted-foreground mt-2">
          {t("description")}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("input_title")}</CardTitle>
            <CardDescription>
              {t("input_desc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                if (error) setError("")
              }}
              placeholder={t("input_placeholder")}
              className={getTextareaClasses('input', !error)}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label id="aes-key-label" htmlFor="key">{t("key_label")}</Label>
                <Button onClick={() => setKey(generateValue(32, keyFormat))} variant="outline" size="sm">
                  <Key className="h-4 w-4 mr-1" />
                  {t("generate_key")}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="key"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder={t("key_placeholder")}
                  className="min-w-36 flex-1 font-mono text-sm"
                />
                <ByteFormatSelect field="key" value={keyFormat} onChange={setKeyFormat} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label id="aes-iv-label" htmlFor="iv">{t("iv_label")}</Label>
                <Button
                  onClick={() => setIv(generateValue(IV_BYTES, ivFormat))}
                  disabled={ivSource !== "manual"}
                  variant="outline"
                  size="sm"
                >
                  <Shield className="h-4 w-4 mr-1" />
                  {t("generate_iv")}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="iv"
                  value={iv}
                  onChange={(e) => setIv(e.target.value)}
                  placeholder={t("iv_placeholder")}
                  disabled={ivSource !== "manual"}
                  className="min-w-36 flex-1 font-mono text-sm"
                />
                <div className="flex min-w-0 items-center gap-2">
                  <Label htmlFor="aes-iv-source">{t("iv_source_label")}</Label>
                  <Select value={ivSource} onValueChange={(value) => setIvSource(value as IvSource)}>
                    <SelectTrigger id="aes-iv-source" className="min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">{t("iv_source_manual")}</SelectItem>
                      <SelectItem value="key">{t("iv_source_key")}</SelectItem>
                      <SelectItem value="ciphertext">{t("iv_source_ciphertext")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <ByteFormatSelect field="iv" value={ivFormat} onChange={setIvFormat} disabled={ivSource !== "manual"} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mode">{t("mode_label")}</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger>
                  <SelectValue placeholder={t("select_mode")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CBC">AES-CBC</SelectItem>
                  <SelectItem value="GCM">AES-GCM</SelectItem>
                  <SelectItem value="ECB">AES-ECB</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="padding">{t("padding_label")}</Label>
              <Select value={padding} onValueChange={setPadding}>
                <SelectTrigger id="padding">
                  <SelectValue placeholder={t("select_padding")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PKCS7">PKCS#7</SelectItem>
                  <SelectItem value="ISO10126">ISO 10126</SelectItem>
                  <SelectItem value="AnsiX923">ANSI X.923</SelectItem>
                  <SelectItem value="ISO97971">ISO/IEC 9797-1</SelectItem>
                  <SelectItem value="ZeroPadding">{t("padding_zero")}</SelectItem>
                  <SelectItem value="NoPadding">{t("padding_none")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Label className="flex items-center gap-2">
              <input type="checkbox" checked={prependIv} onChange={(event) => setPrependIv(event.target.checked)} />
              {t("prepend_iv")}
            </Label>

            {error && (
              <div role="alert" className="text-destructive text-sm">{error}</div>
            )}
            
            <div className="flex gap-2">
              <Button onClick={encryptText} className="flex-1">
                <ShieldCheck className="h-4 w-4 mr-2" />
                {t("encrypt")}
              </Button>
              <Button onClick={decryptText} variant="outline" className="flex-1">
                <Shield className="h-4 w-4 mr-2" />
                {t("decrypt")}
              </Button>
              <Button onClick={clearAll} variant="outline" size="icon">
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("output_title")}</CardTitle>
            <CardDescription>
              {t("output_desc")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={output}
              readOnly
              placeholder={t("output_placeholder")}
              className={getTextareaClasses('output')}
            />

            {generatedIv && (
              <div className="space-y-2">
                <Label htmlFor="aes-generated-iv">{t("generated_iv_label")}</Label>
                <Input id="aes-generated-iv" value={generatedIv} readOnly className="font-mono text-sm" />
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={copyToClipboard} variant="outline" className="flex-1">
                <Copy className="h-4 w-4 mr-2" />
                {common("copy")}
              </Button>
              <Button onClick={downloadText} variant="outline" className="flex-1">
                <Download className="h-4 w-4 mr-2" />
                {common("download")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>{t("tips_title")}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• <strong>{t("tip1_title")}</strong>：{t("tip1_desc")}</p>
          <p>• <strong>{t("tip2_title")}</strong>：{t("tip2_desc")}</p>
          <p>• <strong>{t("tip3_title")}</strong>：{t("tip3_desc")}</p>
          <p>• <strong>{t("tip4_title")}</strong>：{t("tip4_desc")}</p>
        </CardContent>
      </Card>

      {/* SEO 优化内容 */}
      <ToolSEOSection toolId="aes-encrypt-decrypt" />
    </div>
  )
}
