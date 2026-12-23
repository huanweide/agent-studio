import {spawn} from 'node:child_process';
import path from 'node:path';
// 仅向固定的 Google 端点提交用户主动发送的文本，密钥不进页面和命令行。
export function askGemini(text,model='gemini-flash-latest',signal,candidate){
  if(!['gemini-flash-latest','gemini-flash-lite-latest'].includes(model))throw Error('模型无效');
  const code=String.raw`
    $ErrorActionPreference='Stop'
    [Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    $inputData=[Console]::In.ReadToEnd() | ConvertFrom-Json
    $key=if($inputData.candidate){$inputData.candidate}else{[Environment]::GetEnvironmentVariable('GEMINI_API_KEY','User')}
    if(!$key){exit 10}
    try{
      $body=$inputData.body
      $r=Invoke-RestMethod 'https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent' -Headers @{'x-goog-api-key'=$key} -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType 'application/json; charset=utf-8' -MaximumRedirection 0 -TimeoutSec 75
      if($inputData.candidate -and $r.candidates[0].content.parts){[Environment]::SetEnvironmentVariable("GEMINI_API_KEY",$key,"User")}
      [Console]::Write(($r.candidates[0].content.parts | Where-Object {!$_.thought} | ForEach-Object {$_.text}) -join '')
    }catch{if($_.Exception.Response){exit ([int]$_.Exception.Response.StatusCode)};exit 11}
  `;
  return new Promise((resolve,reject)=>{
    const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const child=spawn(exe,['-NoProfile','-NonInteractive','-Command',code],{signal,windowsHide:true,timeout:85000,stdio:['pipe','pipe','ignore']});
    let answer='';
    child.stdout.setEncoding('utf8').on('data',s=>answer+=s);
    child.on('error',()=>reject(Error('无法启动本机 Gemini 请求')));
    child.stdin.on('error',()=>{});
    child.on('close',n=>n===0&&answer.trim()?resolve(answer.trim()):reject(Error(n===10?'未设置 GEMINI_API_KEY':n===429?'Gemini 额度或频率受限':'Gemini 未返回文本，状态 '+n)));
    child.stdin.end(JSON.stringify({candidate,body:JSON.stringify({contents:[{parts:[{text}]}]})}));
  });
}
