import { isCorrectQuizOption, type Quiz } from "@/lib/quiz";

export interface ExportQuizParams {
  format: string;
  quiz: Quiz;
  showAnswers: boolean;
  quizContentElement: HTMLElement;
  t: (key: any, params?: Record<string, string | number>) => string;
  toast: (options: { title?: string; description?: string; variant?: "default" | "destructive"; duration?: number }) => unknown;
}

export async function exportQuizDocument({
  format,
  quiz,
  showAnswers,
  quizContentElement,
  t,
  toast,
}: ExportQuizParams): Promise<void> {
  const quizContentRef = { current: quizContentElement };
      // Create a clone of the quiz content to modify for export
      const element = quizContentRef.current.cloneNode(true) as HTMLElement;
      
      // Remove any buttons or interactive elements
      const buttonsToRemove = element.querySelectorAll('button');
      buttonsToRemove.forEach(button => button.remove());
      
      // 使用測驗主題作為檔名，移除非法字符並轉換為小寫
      const safeTitle = quiz.title
        .trim()
        .replace(/[\\/:*?"<>|]/g, '') // 移除文件系統不允許的字符
        .replace(/\s+/g, '_'); // 將空格替換為下劃線
      
      switch (format) {
        case 'microsoft-word': {
          // 動態導入docx庫，避免SSR問題
          await import('docx').then(async (docx) => {
            try {
              // Create Document with explicit typing
              // Add questions directly to the first section we created above
              const questionParagraphs: any[] = [];
              
              // Create all question paragraphs first
              quiz.questions.forEach((question, index) => {                
                // Add question title
                questionParagraphs.push(
                  new docx.Paragraph({
                    text: `Question ${index + 1}: ${question.questionText}`,
                    heading: docx.HeadingLevel.HEADING_2
                  })
                );
                
                // Add options
                question.options.forEach(option => {
                  const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
                  
                  questionParagraphs.push(
                    new docx.Paragraph({
                      children: [
                        new docx.TextRun({
                          text: `${option.id.toUpperCase()}. ${option.text}`,
                          bold: isCorrect && showAnswers,
                          color: isCorrect && showAnswers ? "2E7D32" : "000000"
                        }),
                        new docx.TextRun({
                          text: isCorrect && showAnswers ? " ✓" : "",
                          bold: true,
                          color: "2E7D32"
                        })
                      ],
                      indent: { left: 720 }
                    })
                  );
                });
                
                // Add explanation (if in teacher mode)
                if (showAnswers) {
                  questionParagraphs.push(
                    new docx.Paragraph({
                      children: [
                        new docx.TextRun({
                          text: t('explanation_colon'),
                          bold: true
                        })
                      ]
                    }),
                    new docx.Paragraph({
                      text: question.explanation,
                      indent: { left: 720 }
                    })
                  );
                }
                
                // Add separator
                questionParagraphs.push(new docx.Paragraph({}));
              });
              
              // Create a new document with all content in one section
              const doc = new docx.Document({
                sections: [{
                  properties: {},
                  children: [
                    // Title
                    new docx.Paragraph({
                      text: quiz.title,
                      heading: docx.HeadingLevel.HEADING_1,
                      alignment: docx.AlignmentType.CENTER
                    }),
                    
                    // Subtitle
                    new docx.Paragraph({
                      text: `${quiz.questions.length} Questions`,
                      alignment: docx.AlignmentType.CENTER
                    }),
                    
                    // All questions
                    ...questionParagraphs
                  ]
                }]
              });
              
              // Convert to Blob and download
              const buffer = await docx.Packer.toBuffer(doc);
              const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `${safeTitle}.docx`;
              link.click();
              
              toast({
                title: t('word_file_downloaded'),
                description: t('word_file_generated_desc'),
                duration: 5000,
              });

              setTimeout(() => URL.revokeObjectURL(url), 100);
            } catch (error) {
              console.error("Word document generation error:", error);
              toast({
                title: t('export_failed'),
                description: t('word_doc_generation_failed'),
                variant: "destructive",
              });
            }
          }).catch(error => {
            console.error("Word document import error:", error);
            toast({
              title: t('export_failed'),
              description: t('word_doc_generation_failed'),
              variant: "destructive",
            });
          });
          break;
        }
        
        case 'google-docs': {
          // 為 Google Docs 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Docs 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });

            docContent += `</div>`;

            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }

            docContent += `</div>`;
          });

          docContent += `
            </body>
            </html>
          `;

          // Open Google Docs in a new tab
          window.open('https://docs.google.com/document/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
              toast({
                title: t('html_content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Docs' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

              toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Docs' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
              toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Docs' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }
        
        case 'microsoft-powerpoint': {
          try {
            const { downloadQuizPowerPoint } = await import('@/lib/powerpoint');
            await downloadQuizPowerPoint(`${safeTitle}.pptx`, {
              title: quiz.title,
              questions: quiz.questions,
              showAnswers,
              explanationLabel: t('explanation_colon'),
              generatedOn: new Date().toLocaleDateString(),
            });
            toast({
              title: t('pptx_file_downloaded'),
              description: t('pptx_file_generated_desc'),
              duration: 5000,
            });
          } catch (error) {
            console.error("PowerPoint generation error:", error);
            toast({
              title: t('export_failed'),
              description: t('pptx_generation_failed'),
              variant: "destructive",
            });
          }
          break;
        }
        
        case 'google-slides': {
          // 為 Google Slides 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Slides 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });
            
            docContent += `</div>`;
            
            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }
            
            docContent += `</div>`;
          });

          docContent += `
              </body>
            </html>
          `;
          
          // Open Google Slides in a new tab
          window.open('https://docs.google.com/presentation/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
              toast({
                title: t('content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Slides' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

          toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Slides' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
            toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Slides' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }

        case 'google-forms': {
          // 為 Google Forms 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Forms 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });

            docContent += `</div>`;

            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }

            docContent += `</div>`;
          });

          docContent += `
            </body>
            </html>
          `;

          // Open Google Forms in a new tab
          window.open('https://docs.google.com/forms/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
            toast({
              title: t('content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Forms' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

              toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Forms' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
              toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Forms' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }

        case 'pdf': {
          const pdfModule = await import('html2pdf.js');
          const html2pdfLib = pdfModule.default;
          // PDF export options
          const exportOptions = {
            margin: [10, 10, 10, 10] as [number, number, number, number],
            filename: `${safeTitle}.pdf`,
            image: { type: 'jpeg' as const, quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm' as const, format: 'a4', orientation: 'portrait' as const }
          };
          
          // Apply special PDF fixes for number alignment
          const styleFixForPDF = document.createElement('style');
          styleFixForPDF.textContent = `
            /* Number circle alignment fixes for PDF */
            .rounded-full {
              position: relative !important;
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
            }
            .rounded-full > span {
              position: absolute !important;
              left: 50% !important;
              top: 50% !important;
              transform: translate(-50%, -50%) !important;
              display: inline-block !important;
              line-height: 1 !important;
              width: auto !important;
              height: auto !important;
            }
          `;
          element.appendChild(styleFixForPDF);
          
          // Generate and download the PDF
          try {
          await html2pdfLib().from(element).set(exportOptions).save();
      
      toast({
              title: t('pdf_file_downloaded'),
              description: t('pdf_file_generated_desc'),
              duration: 5000,
            });
          } catch (pdfError) {
            console.error("PDF generation error:", pdfError);
            toast({
              title: t('export_failed'),
              description: t('pdf_generation_failed'),
              variant: "destructive",
            });
          }
          break;
        }
      }
}
